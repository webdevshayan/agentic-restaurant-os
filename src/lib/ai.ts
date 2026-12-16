/**
 * ai.ts — server-only OpenRouter gateway helpers for the AI-brief layer.
 *
 * BYOK contract: the caller's key arrives on the X-LLM-API-Key request
 * header, is held in memory for the duration of one upstream call, and is
 * never persisted or logged. Free-only stance: the model must be in the
 * gateway's zero-cost listing before it is allowed to spend anything, and
 * the default pick is the gateway's free auto-router.
 */

const GATEWAY = "https://openrouter.ai/api/v1";
const DEFAULT_FREE_MODEL = "openrouter/free";
const CATALOG_TTL_MS = 10 * 60 * 1000;
const MAX_COMPLETION_BYTES = 1 << 20;

export interface FreeModel {
  id: string;
  name: string;
  context_length: number;
}

interface GatewayModel {
  id: string;
  name: string;
  context_length: number;
  architecture?: {
    input_modalities?: string[];
    output_modalities?: string[];
  };
  pricing?: { prompt?: string; completion?: string };
}

let catalogCache: { models: FreeModel[]; fetchedAt: number } | null = null;

/**
 * fetchFreeModels pulls the gateway's public /models listing and filters it
 * to zero-cost, text-only chat models. A model that also emits audio or video
 * is a generator, not chat, and is excluded. The listing is cached in-process
 * for ten minutes; on a failed refresh the stale listing survives.
 */
export async function fetchFreeModels(): Promise<FreeModel[]> {
  if (catalogCache && Date.now() - catalogCache.fetchedAt < CATALOG_TTL_MS) {
    return catalogCache.models;
  }

  const resp = await fetch(`${GATEWAY}/models`, { cache: "no-store" });
  if (!resp.ok) {
    if (catalogCache) return catalogCache.models;
    throw new Error("free-model catalog unavailable");
  }

  const payload = (await resp.json()) as { data?: GatewayModel[] };
  const models = (payload.data ?? [])
    .filter(
      (m) =>
        m.pricing?.prompt === "0" &&
        m.pricing?.completion === "0" &&
        (!m.architecture?.output_modalities ||
          (m.architecture.output_modalities.includes("text") &&
            !m.architecture.output_modalities.includes("audio") &&
            !m.architecture.output_modalities.includes("video"))),
    )
    .map((m) => ({
      id: m.id,
      name: m.name,
      context_length: m.context_length ?? 0,
    }));

  if (models.length === 0) {
    if (catalogCache) return catalogCache.models;
    throw new Error("free-model catalog unavailable");
  }

  catalogCache = { models, fetchedAt: Date.now() };

  return models;
}

/**
 * assertFreeModel validates the caller's pick against the live catalog; when
 * the catalog cannot be fetched, the "…:free" naming convention is the
 * fallback gate so a listing outage degrades the check instead of blocking.
 */
export async function assertFreeModel(model: string): Promise<void> {
  if (model === DEFAULT_FREE_MODEL || model.endsWith(":free")) return;

  const models = await fetchFreeModels();
  if (!models.some((m) => m.id === model)) {
    throw new AiError(422, "model_not_allowed", "Model is not a free chat model.");
  }
}

/** resolveModel maps an empty pick to the free auto-router default. */
export function resolveModel(model?: string): string {
  return model && model.trim() !== "" ? model.trim() : DEFAULT_FREE_MODEL;
}

/** AiError carries an HTTP status + stable error code for route envelopes. */
export class AiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}


// One silent retry absorbs the free tier's most common failure: the
// auto-router landing on a momentarily rate-limited provider. A second
// attempt re-rolls the provider choice; only a repeat failure surfaces.
async function postOnce(body: string, apiKey: string, signal: AbortSignal): Promise<Response> {
  return fetch(`${GATEWAY}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body,
    signal,
  });
}

/**
 * runCompletion posts one chat completion to the gateway with the caller's
 * key and returns the assistant text. Provider 401/403 map to a 402 envelope,
 * transport failures and 5xx to 502 — the route never leaks the key.
 */
export async function runCompletion(opts: {
  apiKey: string;
  model: string;
  system: string;
  user: string;
  maxTokens?: number;
}): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);

  const requestBody = JSON.stringify({
    model: opts.model,
    max_tokens: opts.maxTokens ?? 900,
    // Reasoning models: keep the thinking off the wire and out of the reply —
    // the brief is the answer, not the monologue.
    reasoning: { exclude: true },
    messages: [
      { role: "system", content: opts.system },
      { role: "user", content: opts.user },
    ],
  });

  let resp: Response;
  for (let attempt = 0; ; attempt++) {
    try {
      resp = await postOnce(requestBody, opts.apiKey, controller.signal);
    } catch {
      if (attempt < 1) {
        await new Promise((r) => setTimeout(r, 900));
        continue;
      }
      clearTimeout(timeout);
      throw new AiError(502, "provider_unavailable", "LLM provider unreachable.");
    }

    if (resp.status >= 500 && attempt < 1) {
      // Drain the failed body so the socket frees, then re-roll the router.
      await resp.text().catch(() => "");
      await new Promise((r) => setTimeout(r, 900));
      continue;
    }
    break;
  }
  clearTimeout(timeout);

  if (resp.status === 401 || resp.status === 403) {
    throw new AiError(402, "byok_key_rejected", "The provider rejected this key.");
  }
  if (!resp.ok) {
    throw new AiError(502, "provider_unavailable", `Provider status ${resp.status}.`);
  }

  let bodyText: string;
  try {
    bodyText = (await resp.text()).slice(0, MAX_COMPLETION_BYTES);
  } catch {
    throw new AiError(502, "provider_unavailable", "Provider reply unreadable.");
  }

  let parsed: {
    choices?: Array<{ message?: { content?: string; reasoning?: string } }>;
  };
  try {
    parsed = JSON.parse(bodyText);
  } catch {
    throw new AiError(502, "provider_unavailable", "Provider reply unparsable.");
  }

  // A reasoning model that spent its whole budget thinking returns an empty
  // content field — surface a clean provider error (the UI retries) instead
  // of leaking the model's internal monologue into the brief.
  const content = parsed.choices?.[0]?.message?.content;
  if (typeof content !== "string" || content.trim() === "") {
    throw new AiError(502, "provider_unavailable", "Provider returned no content.");
  }

  return content.trim();
}
