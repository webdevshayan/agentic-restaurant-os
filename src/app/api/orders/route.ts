import { db } from "@/lib/db";
import { ok, bad, handleError } from "@/lib/api";
import { placeOrder, OrderError } from "@/lib/orders";
import { startOfDay, addDays } from "@/lib/format";
import { SlidingWindowLimiter, positiveIntEnv } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Public write rate limit (issue #3): POST /api/orders drives the full
 * automation pipeline (KOT creation, inventory decrement, restock tasks),
 * so unbounded public writes are an abuse surface. Per-process sliding
 * window - the same pattern the /api/agent/run dispatcher uses - checked
 * BEFORE validation, so rejected garbage still counts against the window
 * and buys the attacker nothing. The deployment is a single Node process
 * with SQLite (see PR #4's serializable-write note); multi-process
 * deployments need a shared store, out of scope here.
 */
const ORDER_MAX_PER_MINUTE = positiveIntEnv(process.env.PUBLIC_ORDER_MAX_PER_MINUTE, 30);
const ORDER_LIMITER = new SlidingWindowLimiter(ORDER_MAX_PER_MINUTE, 60 * 1000);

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
    if (!ORDER_LIMITER.tryAcquire()) {
      return bad(
        `Order rate limit exceeded (${ORDER_MAX_PER_MINUTE} orders per minute, per process). Retry shortly.`,
        429,
      );
    }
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
