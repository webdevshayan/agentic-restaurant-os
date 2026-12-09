import { db } from "@/lib/db";
import { ok } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Task board: ?status=open|in_progress|done|all (default open+in_progress). */
export async function GET(request: Request) {
  const status = new URL(request.url).searchParams.get("status");
  const where =
    status && status !== "all"
      ? { status }
      : { status: { in: ["open", "in_progress"] } };

  const tasks = await db.task.findMany({
    where,
    orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
    include: {
      assignee: { select: { id: true, name: true, role: true } },
      inventoryItem: { select: { name: true, unit: true } },
    },
    take: 100,
  });
  return ok({ tasks });
}
