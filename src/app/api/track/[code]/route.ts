import { db } from "@/lib/db";
import { ok, bad, handleError } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ code: string }> };

/** Live tracking for guest-facing order or reservation codes. */
export async function GET(_request: Request, { params }: Params) {
  const { code: rawCode } = await params;
  try {
    const code = decodeURIComponent(rawCode).toUpperCase();

    if (code.startsWith("ORD-")) {
      const order = await db.order.findUnique({
        where: { code },
        include: {
          table: { select: { name: true } },
          items: {
            orderBy: { name: "asc" },
            select: { id: true, name: true, qty: true, lineTotal: true },
          },
          kots: {
            select: { ticketNo: true, status: true, createdAt: true, readyAt: true, servedAt: true },
          },
        },
      });
      if (!order) return bad("No order found for that code.", 404);
      return ok({
        kind: "order",
        order: {
          code: order.code,
          type: order.type,
          status: order.status,
          customerName: order.customerName,
          table: order.table ? { name: order.table.name } : null,
          subtotal: order.subtotal,
          tax: order.tax,
          total: order.total,
          paymentStatus: order.paymentStatus,
          createdAt: order.createdAt,
          servedAt: order.servedAt,
          items: order.items,
          kot: order.kots[0] ?? null,
        },
      });
    }

    if (code.startsWith("RES-")) {
      const reservation = await db.reservation.findUnique({
        where: { code },
        include: { table: { select: { name: true, seats: true, zone: true } } },
      });
      if (!reservation) return bad("No reservation found for that code.", 404);
      return ok({
        kind: "reservation",
        reservation: {
          code: reservation.code,
          name: reservation.name,
          partySize: reservation.partySize,
          dateTime: reservation.dateTime,
          status: reservation.status,
          notes: reservation.notes,
          table: reservation.table,
          createdAt: reservation.createdAt,
        },
      });
    }

    return bad(
      "Code not recognized. Order codes start with ORD-, reservation codes with RES-.",
      404,
    );
  } catch (e) {
    return handleError(e);
  }
}
