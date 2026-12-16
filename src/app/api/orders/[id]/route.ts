import { db } from "@/lib/db";
import { ok, bad, handleError } from "@/lib/api";
import { ORDER_STATUSES } from "@/lib/status";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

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

    if (body.status !== undefined) {
      if (!ORDER_STATUSES.includes(body.status as never)) {
        return bad(`status must be one of: ${ORDER_STATUSES.join(", ")}`);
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
