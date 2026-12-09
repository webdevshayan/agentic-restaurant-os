import { db } from "@/lib/db";
import { ok, handleError } from "@/lib/api";
import { startOfDay, addDays, dateKey } from "@/lib/format";

export const dynamic = "force-dynamic";

/**
 * Owner dashboard summary — every number is computed from the database.
 * Returns revenue today, 7-day series, orders, occupancy, pending kitchen
 * load, low stock, open tasks, upcoming reservations and the agent feed.
 */
export async function GET() {
  try {
    const now = new Date();
    const today = startOfDay(now);
    const weekStart = startOfDay(addDays(now, -6));

    const [todayOrders, weekOrders, tables, pendingKots, lowStock, openTasks, upcomingToday, runs, weekItems] =
      await Promise.all([
        db.order.findMany({
          where: { createdAt: { gte: today }, status: { not: "cancelled" } },
          select: { total: true, subtotal: true, tax: true, status: true, createdAt: true },
        }),
        db.order.findMany({
          where: {
            createdAt: { gte: weekStart },
            status: { not: "cancelled" },
          },
          select: { createdAt: true, total: true },
        }),
        db.restaurantTable.findMany({ select: { id: true, status: true, name: true } }),
        db.kot.count({ where: { status: { in: ["placed", "preparing"] } } }),
        db.inventoryItem.count({ where: { stockQty: { lte: db.inventoryItem.fields.reorderPoint } } }),
        db.task.count({ where: { status: { in: ["open", "in_progress"] } } }),
        db.reservation.count({
          where: { dateTime: { gte: now, lt: addDays(today, 1) }, status: "confirmed" },
        }),
        db.agentRun.findMany({ orderBy: { createdAt: "desc" }, take: 6 }),
        db.orderItem.findMany({
          where: { order: { createdAt: { gte: weekStart }, status: { not: "cancelled" } } },
          select: { name: true, qty: true, lineTotal: true },
        }),
      ]);

    const revenueToday = Math.round(todayOrders.reduce((a, o) => a + o.total, 0) * 100) / 100;
    const avgTicket = todayOrders.length > 0 ? Math.round((revenueToday / todayOrders.length) * 100) / 100 : 0;

    // 7-day revenue series (fills zero days).
    const seriesMap = new Map<string, { revenue: number; orders: number }>();
    for (let i = 6; i >= 0; i--) {
      seriesMap.set(dateKey(addDays(now, -i)), { revenue: 0, orders: 0 });
    }
    for (const o of weekOrders) {
      const key = dateKey(o.createdAt);
      const agg = seriesMap.get(key);
      if (agg) {
        agg.revenue += o.total;
        agg.orders += 1;
      }
    }
    const revenue7d = [...seriesMap.entries()].map(([date, v]) => ({
      date,
      revenue: Math.round(v.revenue * 100) / 100,
      orders: v.orders,
    }));
    const revenue7dTotal = Math.round(weekOrders.reduce((a, o) => a + o.total, 0) * 100) / 100;

    // Occupancy: tables currently marked occupied.
    const occupied = tables.filter((t) => t.status === "occupied").length;
    const occupancyPct = tables.length > 0 ? Math.round((occupied / tables.length) * 100) : 0;

    // Top sellers over the trailing 7 days.
    const itemAgg = new Map<string, { qty: number; revenue: number }>();
    for (const oi of weekItems) {
      const agg = itemAgg.get(oi.name) ?? { qty: 0, revenue: 0 };
      agg.qty += oi.qty;
      agg.revenue += oi.lineTotal;
      itemAgg.set(oi.name, agg);
    }
    const topItems = [...itemAgg.entries()]
      .map(([name, v]) => ({ name, qty: v.qty, revenue: Math.round(v.revenue * 100) / 100 }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);

    // Agent feed: parse the stored output JSON to surface each summary.
    const agentFeed = runs.map((run) => {
      let summary = "";
      try {
        const parsed = JSON.parse(run.output) as { summary?: string };
        summary = parsed.summary ?? "";
      } catch {
        summary = "";
      }
      return {
        id: run.id,
        agent: run.agent,
        createdAt: run.createdAt,
        summary,
      };
    });

    const statusCounts = todayOrders.reduce<Record<string, number>>((acc, o) => {
      acc[o.status] = (acc[o.status] ?? 0) + 1;
      return acc;
    }, {});

    return ok({
      revenueToday,
      ordersToday: todayOrders.length,
      avgTicket,
      statusCounts,
      revenue7d,
      revenue7dTotal,
      occupancy: {
        occupied,
        total: tables.length,
        pct: occupancyPct,
      },
      pendingKots,
      lowStock,
      openTasks,
      upcomingToday,
      topItems,
      agentFeed,
    });
  } catch (e) {
    return handleError(e);
  }
}
