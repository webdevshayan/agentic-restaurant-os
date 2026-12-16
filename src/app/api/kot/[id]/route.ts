import { db } from "@/lib/db";
import { ok, bad, handleError } from "@/lib/api";
import { KOT_FLOW } from "@/lib/status";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/**
 * KOT status transition — must move exactly one step forward:
 * placed -> preparing -> ready -> served.
 * Serving a dine-in KOT frees its table into "cleaning".
 */
export async function PATCH(request: Request, { params }: Params) {
  const { id } = await params;
  try {
    const body = (await request.json()) as { status?: string };
    const next = body.status;
    if (!next || !KOT_FLOW.includes(next as never)) {
      return bad(`status must be one of: ${KOT_FLOW.join(", ")}`);
    }

    const kot = await db.kot.findUnique({
      where: { id: id },
      include: { order: true },
    });
    if (!kot) return bad("Ticket not found.", 404);

    const currentIdx = KOT_FLOW.indexOf(kot.status as never);
    const nextIdx = KOT_FLOW.indexOf(next as never);
    if (nextIdx !== currentIdx + 1) {
      return bad(
        `Invalid transition: ${kot.status} can only move to ${
          KOT_FLOW[Math.min(currentIdx + 1, KOT_FLOW.length - 1)]
        }.`,
        422,
      );
    }

    const now = new Date();
    const updated = await db.kot.update({
      where: { id: kot.id },
      data: {
        status: next,
        ...(next === "ready" ? { readyAt: now } : {}),
        ...(next === "served" ? { servedAt: now } : {}),
      },
      include: {
        order: {
          select: {
            id: true,
            code: true,
            type: true,
            tableId: true,
          },
        },
      },
    });

    if (next === "served") {
      await db.order.update({
        where: { id: kot.orderId },
        data: { status: "served", servedAt: now },
      });
      if (kot.order.type === "dine_in" && kot.order.tableId) {
        await db.restaurantTable.update({
          where: { id: kot.order.tableId },
          data: { status: "cleaning" },
        });
      }
    }

    return ok({ kot: updated });
  } catch (e) {
    return handleError(e);
  }
}
