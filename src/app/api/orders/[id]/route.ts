import { db } from "@/lib/db";
import { ok, bad, handleError } from "@/lib/api";
import { ORDER_STATUSES } from "@/lib/status";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/**
 * Legal status transitions — compare-and-swap (issue #2): a status write
 * only lands while the order is still in a state the transition may start
 * from. The check and the write are one atomic UPDATE, so concurrent
 * writers cannot interleave; the loser matches zero rows and is rejected
 * with 409, never applied.
 *   placed -> preparing -> ready -> served -> completed
 *   cancelled from any active state (placed | preparing | ready)
 * Takeout orders may complete at pickup (ready -> completed).
 */
const ORDER_TRANSITIONS: Record<string, string[]> = {
  preparing: ["placed"],
  ready: ["preparing"],
  served: ["ready"],
  completed: ["served", "ready"],
  cancelled: ["placed", "preparing", "ready"],
};

/** Update order status and/or payment (billing). */
export async function PATCH(request: Request, { params }: Params) {
  const { id } = await params;
  try {
    const body = (await request.json()) as {
      status?: string;
      paymentStatus?: string;
      paymentMethod?: string;
    };

    const data: {
      status?: string;
      paymentStatus?: string;
      paymentMethod?: string;
      servedAt?: Date;
    } = {};
    let allowedFrom: string[] | null = null;

    if (body.status !== undefined) {
      if (!ORDER_STATUSES.includes(body.status as never)) {
        return bad(`status must be one of: ${ORDER_STATUSES.join(", ")}`);
      }
      allowedFrom = ORDER_TRANSITIONS[body.status];
      if (!allowedFrom) {
        return bad(
          "status 'placed' is set at creation; transition to preparing, ready, served, completed or cancelled.",
          400,
        );
      }
      data.status = body.status;
      if (body.status === "served") data.servedAt = new Date();
    }
    if (body.paymentStatus !== undefined) {
      if (!["unpaid", "paid"].includes(body.paymentStatus)) {
        return bad("paymentStatus must be unpaid or paid.");
      }
      data.paymentStatus = body.paymentStatus;
    }
    if (body.paymentMethod !== undefined) {
      data.paymentMethod = body.paymentMethod;
    }
    if (Object.keys(data).length === 0) {
      return bad("Nothing to update.");
    }

    if (allowedFrom) {
      // CAS: zero rows matched means the order moved on (or does not exist).
      const cas = await db.order.updateMany({
        where: { id: id, status: { in: allowedFrom } },
        data,
      });
      if (cas.count === 0) {
        const current = await db.order.findUnique({ where: { id: id } });
        return bad(
          current
            ? `Stale transition: order is "${current.status}"; "${data.status}" must come from ${allowedFrom.join(" | ")}.`
            : "Order not found.",
          current ? 409 : 404,
        );
      }
      const updated = await db.order.findUnique({
        where: { id: id },
        include: { items: true, table: { select: { name: true } } },
      });
      return ok({ order: updated });
    }

    const order = await db.order.update({
      where: { id: id },
      data,
      include: { items: true, table: { select: { name: true } } },
    });
    return ok({ order });
  } catch (e) {
    return handleError(e);
  }
}
