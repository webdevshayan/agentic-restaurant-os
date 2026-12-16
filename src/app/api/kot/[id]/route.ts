import { db } from "@/lib/db";
import { ok, bad, handleError } from "@/lib/api";
import { KOT_FLOW } from "@/lib/status";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/**
 * KOT status transition — must move exactly one step forward:
 * placed -> preparing -> ready -> served.
 * Serving a dine-in KOT frees its table into "cleaning".
 *
 * Concurrency (issue #2): the write is a compare-and-swap — it only lands
 * while the row is still in the state this writer observed. Two concurrent
 * writers both seeing "placed" cannot both win; the loser's UPDATE matches
 * zero rows and is rejected with 409, never applied. Side effects (order
 * served, table cleaning) commit in the same transaction as the CAS.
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

    // A write that targets the state the row is already in is stale —
    // reject 409 before the one-step validation so replays are never
    // mistaken for validation failures.
    if (next === kot.status) {
      return bad(`Stale transition: ticket is already "${kot.status}".`, 409);
    }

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
    const updated = await db.$transaction(async (tx) => {
      // CAS: condition on the exact status this writer observed.
      const cas = await tx.kot.updateMany({
        where: { id: kot.id, status: kot.status },
        data: {
          status: next,
          ...(next === "ready" ? { readyAt: now } : {}),
          ...(next === "served" ? { servedAt: now } : {}),
        },
      });
      if (cas.count === 0) return null;

      if (next === "served") {
        await tx.order.update({
          where: { id: kot.orderId },
          data: { status: "served", servedAt: now },
        });
        if (kot.order.type === "dine_in" && kot.order.tableId) {
          await tx.restaurantTable.update({
            where: { id: kot.order.tableId },
            data: { status: "cleaning" },
          });
        }
      }

      return tx.kot.findUnique({
        where: { id: kot.id },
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
    });

    if (!updated) {
      const current = await db.kot.findUnique({ where: { id: id } });
      return bad(
        current
          ? `Stale transition: ticket is already "${current.status}".`
          : "Ticket not found.",
        current ? 409 : 404,
      );
    }

    return ok({ kot: updated });
  } catch (e) {
    return handleError(e);
  }
}
