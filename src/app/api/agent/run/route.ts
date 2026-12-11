import { db } from "@/lib/db";
import { ok, bad, handleError } from "@/lib/api";
import { AGENT_IDS } from "@/lib/agent-catalog";
import { runAgent } from "@/lib/agents";
import { checkAccess } from "@/lib/api-auth";
import { SlidingWindowLimiter, hourlyRowCap, positiveIntEnv } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Agent dispatcher. POST { agent: "<id>" } runs the agent over live database
 * state, logs an AgentRun row (input + output JSON) and returns the result.
 * Deterministic: no external AI calls, no API keys.
 *
 * Cost controls (issue #9): owner bearer gate (re-checked here in addition
 * to middleware - this route writes rows), a per-process sliding-window rate
 * limit, and a hard hourly cap on AgentRun rows measured from the database.
 */

const RUN_LIMITER = new SlidingWindowLimiter(
  positiveIntEnv(process.env.AGENT_RUN_MAX_PER_HOUR, 12),
  60 * 60 * 1000,
);

export async function POST(request: Request) {
  try {
    const access = checkAccess("POST", "/api/agent/run", request.headers.get("authorization"), {
      ownerToken: process.env.API_OWNER_TOKEN,
      staffToken: process.env.API_STAFF_TOKEN,
    });
    if (!access.allowed) {
      return bad(
        access.status === 503
          ? "Agent runs are disabled: API_OWNER_TOKEN is not configured on the server."
          : access.status === 403
            ? "Owner credential required to run agents."
            : "Missing or invalid bearer token.",
        access.status,
      );
    }
    if (!RUN_LIMITER.tryAcquire()) {
      return bad(
        `Agent run rate limit exceeded (${positiveIntEnv(process.env.AGENT_RUN_MAX_PER_HOUR, 12)} runs per hour, per process). Retry later.`,
        429,
      );
    }
    const dbCap = positiveIntEnv(process.env.AGENT_RUN_DB_CAP_PER_HOUR, 60);
    const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const recentRows = await db.agentRun.count({ where: { createdAt: { gte: hourAgo } } });
    const cap = hourlyRowCap(recentRows, dbCap);
    if (!cap.allowed) {
      return bad(
        `AgentRun storage cap reached (${dbCap} rows in the last hour). Runs are rejected until older rows age out of the window.`,
        429,
      );
    }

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
