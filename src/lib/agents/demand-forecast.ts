/**
 * demand-forecast — weekday moving-average forecast over the trailing 14 days
 * of real order rows, projecting the next 7 days. Pure math, no external calls.
 */

import { db } from "../db";
import { dateKey, dayLabel, startOfDay, addDays } from "../format";

const TRAILING_DAYS = 14;
const FORECAST_DAYS = 7;

interface DayPoint {
  date: string;
  day: string;
  weekday: number;
  orders: number;
  revenue: number;
}

export async function runDemandForecast() {
  const now = new Date();
  const windowStart = startOfDay(addDays(now, -(TRAILING_DAYS - 1)));

  const orders = await db.order.findMany({
    where: {
      createdAt: { gte: windowStart },
      status: { not: "cancelled" },
    },
    select: { createdAt: true, total: true },
  });

  const byDay = new Map<string, { orders: number; revenue: number }>();
  for (const o of orders) {
    const key = dateKey(o.createdAt);
    const agg = byDay.get(key) ?? { orders: 0, revenue: 0 };
    agg.orders += 1;
    agg.revenue += o.total;
    byDay.set(key, agg);
  }

  const history: DayPoint[] = [];
  for (let i = TRAILING_DAYS - 1; i >= 0; i--) {
    const day = startOfDay(addDays(now, -i));
    const key = dateKey(day);
    const agg = byDay.get(key) ?? { orders: 0, revenue: 0 };
    history.push({
      date: key,
      day: dayLabel(day),
      weekday: day.getDay(),
      orders: agg.orders,
      revenue: Math.round(agg.revenue * 100) / 100,
    });
  }

  // Per-weekday averages across the trailing window.
  const sums = new Map<number, { orders: number; revenue: number; n: number }>();
  for (const point of history) {
    const s = sums.get(point.weekday) ?? { orders: 0, revenue: 0, n: 0 };
    s.orders += point.orders;
    s.revenue += point.revenue;
    s.n += 1;
    sums.set(point.weekday, s);
  }

  const weekdayAvg = new Map<number, { orders: number; revenue: number }>();
  for (const [weekday, s] of sums) {
    weekdayAvg.set(weekday, {
      orders: s.orders / s.n,
      revenue: s.revenue / s.n,
    });
  }

  const forecast = [];
  for (let i = 0; i < FORECAST_DAYS; i++) {
    const day = startOfDay(addDays(now, i + 1));
    const avg = weekdayAvg.get(day.getDay()) ?? { orders: 0, revenue: 0 };
    forecast.push({
      date: dateKey(day),
      day: dayLabel(day),
      weekday: day.getDay(),
      expectedOrders: Math.round(avg.orders * 10) / 10,
      expectedRevenue: Math.round(avg.revenue * 100) / 100,
    });
  }

  const totalExpectedOrders =
    Math.round(forecast.reduce((acc, f) => acc + f.expectedOrders, 0) * 10) / 10;
  const totalExpectedRevenue =
    Math.round(forecast.reduce((acc, f) => acc + f.expectedRevenue, 0) * 100) /
    100;

  return {
    summary: `Next 7 days: ~${Math.round(totalExpectedOrders)} orders and $${totalExpectedRevenue.toFixed(
      2,
    )} projected (weekday moving average over trailing ${TRAILING_DAYS} days).`,
    data: {
      method: `weekday moving average over trailing ${TRAILING_DAYS} days`,
      trailingDays: TRAILING_DAYS,
      observedOrders: orders.length,
      history,
      forecast,
      totals: {
        expectedOrders: totalExpectedOrders,
        expectedRevenue: totalExpectedRevenue,
      },
    },
  };
}
