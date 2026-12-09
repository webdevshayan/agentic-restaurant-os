import { db } from "@/lib/db";
import { ok, handleError } from "@/lib/api";
import { placeOrder, OrderError } from "@/lib/orders";
import { startOfDay, addDays } from "@/lib/format";

export const dynamic = "force-dynamic";

/** List orders. Filters: ?range=today|7d|all, ?status=, ?limit= */
export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const range = params.get("range") ?? "today";
    const status = params.get("status");
    const limit = Math.min(200, Number(params.get("limit") ?? 100));

    let createdAt: { gte: Date } | undefined;
    if (range === "today") createdAt = { gte: startOfDay(new Date()) };
    if (range === "7d") createdAt = { gte: startOfDay(addDays(new Date(), -6)) };

    const orders = await db.order.findMany({
      where: {
        ...(createdAt ? { createdAt } : {}),
        ...(status ? { status } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: limit,
      include: {
        table: { select: { name: true } },
        items: { select: { name: true, qty: true } },
        kots: { select: { ticketNo: true, status: true } },
      },
    });
    return ok({ orders });
  } catch (e) {
    return handleError(e);
  }
}

/** Public order placement — runs the full automation pipeline. */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const order = await placeOrder(body);
    return ok(
      {
        order: {
          id: order.id,
          code: order.code,
          type: order.type,
          status: order.status,
          subtotal: order.subtotal,
          tax: order.tax,
          total: order.total,
          table: order.table ? { name: order.table.name } : null,
          items: order.items.map((i) => ({
            name: i.name,
            qty: i.qty,
            lineTotal: i.lineTotal,
          })),
        },
        trackUrl: `/track/${order.code}`,
      },
      201,
    );
  } catch (e) {
    if (e instanceof OrderError) return handleError(e);
    return handleError(e);
  }
}
