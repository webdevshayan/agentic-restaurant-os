"use client";

/**
 * AI assist + BYOK surfaces for the agentic dashboards.
 *
 * The user's gateway key lives in sessionStorage only (`ro.llm.key`), rides
 * every AI request on the X-LLM-API-Key header, and dies with the tab. The
 * model pick (`ro.llm.model`) comes from the gateway's FREE catalog only —
 * the selector cannot offer a paid option, and the backend re-validates the
 * pick anyway. Empty pick = the free auto-router default.
 *
 * The brief itself is grounded: the backend runs the deterministic agent
 * first and instructs the model to narrate only those numbers, so the AI
 * layer adds language, not fiction.
 */

import { useCallback, useEffect, useState } from "react";
import { Loader2, Settings2, Sparkles, X } from "lucide-react";

import { Button, Card } from "@/components/ui";

const KEY_STORAGE = "ro.llm.key";
const MODEL_STORAGE = "ro.llm.model";

interface FreeModel {
  id: string;
  name: string;
  context_length: number;
}

export function getLlmKey(): string {
  return sessionStorage.getItem(KEY_STORAGE) ?? "";
}

export function getLlmModel(): string {
  return sessionStorage.getItem(MODEL_STORAGE) ?? "";
}

/** Error-code → user-safe copy for the AI routes. */
function assistErrorMessage(code: string): string {
  switch (code) {
    case "byok_key_required":
      return "Add your LLM API key in AI Settings first — it stays in this tab and is never stored server-side.";
    case "byok_key_rejected":
      return "The gateway rejected this key. Check it and paste it again in AI Settings.";
    case "model_not_allowed":
      return "That model is not free. Pick one from the AI Settings model list.";
    case "agent_failed":
      return "The underlying agent run failed — try again.";
    case "provider_unavailable":
      return "The free model is busy or unavailable upstream right now. Retry shortly or pick another free model.";
    default:
      return "AI brief failed. Try again.";
  }
}

/**
 * AI settings modal: BYOK key + free-model picker. The catalog loads lazily
 * on first open, and the key is validated implicitly by the next brief (the
 * settings surface performs no network write with it).
 */
export function AiSettings({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [draft, setDraft] = useState("");
  const [saved, setSaved] = useState(false);
  const [visible, setVisible] = useState(false);
  const [models, setModels] = useState<FreeModel[]>([]);
  const [defaultModel, setDefaultModel] = useState("openrouter/free");
  const [picked, setPicked] = useState("");
  const [modelsFailed, setModelsFailed] = useState(false);

  // Reset the panel state each time it opens. Next 15's react-hooks rule bans
  // synchronous setState inside an effect, so the reset uses the
  // React-endorsed "adjust state during render from a previous render"
  // pattern and the effect keeps only the async model-catalog fetch.
  const [prevOpen, setPrevOpen] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open) {
      setDraft("");
      setVisible(false);
      setSaved(getLlmKey() !== "");
      setPicked(getLlmModel());
    }
  }

  useEffect(() => {
    if (!open) return;
    fetch("/api/ai/models")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("catalog"))))
      .then((d: { models: FreeModel[]; default: string }) => {
        setModels(d.models);
        setDefaultModel(d.default);
      })
      .catch(() => setModelsFailed(true));
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/40 p-3 sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="AI settings"
    >
      <Card className="max-h-[90vh] w-full max-w-md overflow-auto">
        <div className="flex items-center justify-between border-b border-stone-200 pb-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-stone-900">
            <Settings2 className="h-4 w-4" aria-hidden /> AI Settings
          </h2>
          <button
            type="button"
            aria-label="Close AI settings"
            onClick={onClose}
            className="rounded p-1 text-stone-500 hover:text-stone-900"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        <div className="flex flex-col gap-4 py-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="ai-key-input" className="text-xs font-medium text-stone-700">
              LLM API key (OpenRouter)
            </label>
            {saved ? (
              <p className="text-sm text-stone-500" aria-label="Saved key is masked">
                <span aria-hidden="true">••••••••••••</span> — stored in this tab only.
              </p>
            ) : (
              <input
                id="ai-key-input"
                type={visible ? "text" : "password"}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="sk-or-v1-..."
                autoComplete="off"
                className="h-10 w-full rounded-lg border border-stone-300 bg-white px-3 text-sm text-stone-900 placeholder:text-stone-400"
              />
            )}
            <button
              type="button"
              onClick={() => {
                if (saved) {
                  sessionStorage.removeItem(KEY_STORAGE);
                  setSaved(false);
                  return;
                }
                setVisible((v) => !v);
              }}
              className="self-start text-xs font-medium text-stone-500 underline hover:text-stone-800"
            >
              {saved ? "Replace key" : visible ? "Hide while typing" : "Show while typing"}
            </button>
            <p className="text-xs text-stone-500">
              Bring your own key: it lives in this tab&apos;s sessionStorage, is attached
              per-request on the X-LLM-API-Key header, and is never persisted or logged.
              Closing the tab erases it.
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="ai-model-select" className="text-xs font-medium text-stone-700">
              AI model (free models only)
            </label>
            {modelsFailed ? (
              <p className="text-xs text-stone-500">
                Model list unavailable — the free default ({defaultModel}) is used.
              </p>
            ) : (
              <select
                id="ai-model-select"
                value={picked}
                onChange={(e) => {
                  setPicked(e.target.value);
                  if (e.target.value === "") sessionStorage.removeItem(MODEL_STORAGE);
                  else sessionStorage.setItem(MODEL_STORAGE, e.target.value);
                }}
                className="h-10 w-full rounded-lg border border-stone-300 bg-white px-2 text-sm text-stone-900"
              >
                <option value="">{defaultModel} (default)</option>
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} — {Math.round(m.context_length / 1000)}k ctx
                  </option>
                ))}
              </select>
            )}
            <p className="text-xs text-stone-500">
              The list is fetched live from the gateway and contains zero-cost chat
              models only; paid picks are rejected server-side.
            </p>
          </div>

          <p className="text-xs text-stone-500">
            Briefs are grounded: the deterministic agent runs first and the model only
            narrates its real numbers.
          </p>
        </div>

        <div className="flex items-center justify-between border-t border-stone-200 pt-3">
          {saved ? (
            <Button
              variant="ghost"
              onClick={() => {
                sessionStorage.removeItem(KEY_STORAGE);
                setSaved(false);
              }}
            >
              Remove key
            </Button>
          ) : (
            <span />
          )}
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </Card>
    </div>
  );
}

interface BriefState {
  loading: boolean;
  brief: string;
  model: string;
  error: string;
}

/** AiBrief — one grounded AI brief button + result panel per agent card. */
export function AiBrief({ agentId }: { agentId: string }) {
  const [state, setState] = useState<BriefState>({
    loading: false,
    brief: "",
    model: "",
    error: "",
  });
  const [settingsOpen, setSettingsOpen] = useState(false);

  const request = useCallback(async () => {
    const key = getLlmKey();
    if (key === "") {
      setSettingsOpen(true);
      return;
    }

    setState({ loading: true, brief: "", model: "", error: "" });
    try {
      const res = await fetch("/api/ai/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-LLM-API-Key": key },
        body: JSON.stringify({
          agent: agentId,
          ...(getLlmModel() ? { model: getLlmModel() } : {}),
        }),
      });
      const body = (await res.json()) as {
        brief?: string;
        model?: string;
        error?: string;
      };
      if (!res.ok) {
        setState({
          loading: false,
          brief: "",
          model: "",
          error: assistErrorMessage(body.error ?? ""),
        });
        return;
      }
      setState({
        loading: false,
        brief: body.brief ?? "",
        model: body.model ?? "",
        error: "",
      });
    } catch {
      setState({ loading: false, brief: "", model: "", error: assistErrorMessage("") });
    }
  }, [agentId]);

  return (
    <div className="mt-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" onClick={request} disabled={state.loading} className="flex-1">
          {state.loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Thinking...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" aria-hidden /> AI brief
            </>
          )}
        </Button>
        {state.model && !state.loading ? (
          <span className="font-mono text-[10px] text-stone-400">{state.model}</span>
        ) : null}
      </div>
      {state.error ? (
        <p role="alert" className="mt-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
          {state.error}{" "}
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="font-medium underline"
          >
            Open AI Settings
          </button>
        </p>
      ) : null}
      {state.brief ? (
        <div className="mt-2 rounded-lg border border-indigo-200 bg-indigo-50 p-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
            AI brief — grounded in the run above
          </p>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-stone-700">
            {state.brief}
          </p>
        </div>
      ) : null}

      <AiSettings open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
