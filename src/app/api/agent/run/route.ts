import { db } from "@/lib/db";
import { ok, bad, handleError } from "@/lib/api";
import { AGENT_IDS } from "@/lib/agent-catalog";
import { runAgent } from "@/lib/agents";

export const dynamic = "force-dynamic";

/**
 * Agent dispatcher. POST { agent: "<id>" } runs the agent over live database
 * state, logs an AgentRun row (input + output JSON) and returns the result.
 * Deterministic: no external AI calls, no API keys.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { agent?: string };
    const agent = body.agent;

    if (!agent) {
      return bad("Body must include { agent: \"<id>\" }.");
    }
    if (!AGENT_IDS.includes(agent)) {
      return bad(
        `Unknown agent "${agent}". Valid agents: ${AGENT_IDS.join(", ")}.`,
        404,
      );
    }

    const result = await runAgent(agent);
    const run = await db.agentRun.create({
      data: {
        agent,
        input: JSON.stringify(body),
        output: JSON.stringify(result),
      },
    });

    return ok({ runId: run.id, agent, ...result }, 201);
  } catch (e) {
    return handleError(e);
  }
}
