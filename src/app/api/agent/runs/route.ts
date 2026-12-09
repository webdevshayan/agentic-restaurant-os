import { db } from "@/lib/db";
import { ok } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Run log — newest first. ?limit=50 (max 200). */
export async function GET(request: Request) {
  const limit = Math.min(
    200,
    Math.max(1, Number(new URL(request.url).searchParams.get("limit") ?? 50)),
  );
  const runs = await db.agentRun.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  const runsView = runs.map((run) => {
    let summary = "";
    let data: unknown = null;
    try {
      const parsed = JSON.parse(run.output) as { summary?: string; data?: unknown };
      summary = parsed.summary ?? "";
      data = parsed.data ?? null;
    } catch {
      summary = "";
    }
    return {
      id: run.id,
      agent: run.agent,
      input: run.input,
      summary,
      data,
      createdAt: run.createdAt,
    };
  });

  return ok({ runs: runsView });
}
