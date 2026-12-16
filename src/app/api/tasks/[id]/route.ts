import { db } from "@/lib/db";
import { ok, bad, handleError } from "@/lib/api";
import { TASK_STATUSES } from "@/lib/status";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Complete / reassign / reopen tasks. */
export async function PATCH(request: Request, { params }: Params) {
  const { id } = await params;
  try {
    const body = (await request.json()) as {
      status?: string;
      assigneeId?: string | null;
    };

    const data: {
      status?: string;
      assigneeId?: string | null;
      completedAt?: Date | null;
    } = {};

    if (body.status !== undefined) {
      if (!TASK_STATUSES.includes(body.status as never)) {
        return bad(`status must be one of: ${TASK_STATUSES.join(", ")}`);
      }
      data.status = body.status;
      data.completedAt = body.status === "done" ? new Date() : null;
    }
    if (body.assigneeId !== undefined) {
      data.assigneeId = body.assigneeId || null;
    }
    if (Object.keys(data).length === 0) {
      return bad("Nothing to update.");
    }

    const task = await db.task.update({
      where: { id: id },
      data,
      include: {
        assignee: { select: { id: true, name: true, role: true } },
        inventoryItem: { select: { name: true, unit: true } },
      },
    });
    return ok({ task });
  } catch (e) {
    return handleError(e);
  }
}
