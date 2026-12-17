/**
 * POST /api/ai/assist — the AI-brief layer over the deterministic agents.
 *
 * Flow: run the requested agent against live data (the same deterministic
 * run the Agents panel shows), then hand its grounded output to the caller's
 * free-model choice for a natural-language owner brief. The LLM narrates the
 * numbers — it never invents them; the prompt carries only the agent's real
 * output and instructs the model to stay inside it.
 *
 * BYOK: the caller's key rides the X-LLM-API-Key header, in memory only.
 * Free-only: the model is validated against the gateway's zero-cost catalog
 * before the call; empty pick = the free auto-router default.
 */

import { NextResponse } from "next/server";

import { AGENT_IDS } from "@/lib/agent-catalog";
import { runAgent } from "@/lib/agents";
import { AiError, assertFreeModel, resolveModel, runCompletion } from "@/lib/ai";
import { checkAccess } from "@/lib/api-auth";
import { bad } from "@/lib/api";

export const dynamic = "force-dynamic";

const MAX_DATA_JSON = 6000; // chars of agent JSON handed to the prompt

interface AssistBody {
  agent?: string;
  model?: string;
}

export async function POST(request: Request) {
  // Owner gate re-checked here in addition to middleware (the agent/run
  // dispatcher pattern, issue #3): this route dispatches external model
  // calls under the caller's key and runs agents over live data, so the
  // route itself is the wall - the credential layer must answer before the
  // BYOK layer, never after it.
  const access = checkAccess(
    "POST",
    "/api/ai/assist",
    request.headers.get("authorization"),
    {
      ownerToken: process.env.API_OWNER_TOKEN,
      staffToken: process.env.API_STAFF_TOKEN,
    },
  );
  if (!access.allowed) {
    return bad(
      access.status === 503
        ? "The AI assist surface is disabled: API_OWNER_TOKEN is not configured on the server."
        : access.status === 403
          ? "Owner credential required for the AI assist surface."
          : "Missing or invalid bearer token.",
      access.status,
    );
  }

  const apiKey = request.headers.get("x-llm-api-key")?.trim() ?? "";
  if (apiKey === "") {
    return NextResponse.json({ error: "byok_key_required" }, { status: 401 });
  }

  let body: AssistBody;
  try {
    body = (await request.json()) as AssistBody;
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 422 });
  }

  const agent = body.agent?.trim() ?? "";
  if (agent === "" || !AGENT_IDS.includes(agent as (typeof AGENT_IDS)[number])) {
    return NextResponse.json(
      { error: "unknown_agent", valid: AGENT_IDS },
      { status: 422 },
    );
  }

  const model = resolveModel(body.model);
  try {
    await assertFreeModel(model);
  } catch (error) {
    if (error instanceof AiError) {
      return NextResponse.json({ error: error.code }, { status: error.status });
    }
    return NextResponse.json({ error: "provider_unavailable" }, { status: 502 });
  }

  // The grounded context: the deterministic agent run over live data.
  let result;
  try {
    result = await runAgent(agent);
  } catch {
    return NextResponse.json({ error: "agent_failed" }, { status: 502 });
  }

  const dataJson = JSON.stringify(result.data, null, 1).slice(0, MAX_DATA_JSON);
  const system =
    "You are the AI assistant inside a restaurant operations app. You receive " +
    "the deterministic output of an operations agent (real numbers from the " +
    "restaurant's own database). Write a short, plain-language brief for the " +
    "owner: what the data says, the 2-3 actions that matter, and any risk to " +
    "watch. Never invent numbers — use only what you are given. Keep it under " +
    "180 words. Start with one headline line.";
  const user = `Agent: ${agent}\nSummary: ${result.summary}\nData (JSON):\n${dataJson}`;

  try {
    const brief = await runCompletion({ apiKey, model, system, user });

    return NextResponse.json({ agent, model, summary: result.summary, brief });
  } catch (error) {
    if (error instanceof AiError) {
      return NextResponse.json({ error: error.code }, { status: error.status });
    }
    return NextResponse.json({ error: "provider_unavailable" }, { status: 502 });
  }
}
