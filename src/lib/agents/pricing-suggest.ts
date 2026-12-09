/**
 * pricing-suggest — margin/price rules per menu item, combining food-cost %
 * with 14-day sales popularity (real sums over OrderItem rows).
 */

import { db } from "../db";
import { money, addDays, startOfDay } from "../format";

interface Suggestion {
  itemId: string;
  item: string;
  category: string;
  price: number;
  cost: number;
  unitsSold: number;
  revenue: number;
  foodCostPct: number;
  action: "raise_price" | "feature" | "bundle_or_discount" | "keep" | "review";
  suggestedPrice?: number;
  rationale: string;
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(
    sorted.length - 1,
    Math.floor(p * (sorted.length - 1) + 0.5),
  );
  return sorted[idx];
}

/** Snap a price upward to the nearest quarter. */
function snapUp(n: number): number {
  return Math.ceil(n * 4) / 4;
}

export async function runPricingSuggest() {
  const since = startOfDay(addDays(new Date(), -13));

  const items = await db.menuItem.findMany({
    include: {
      category: true,
      orderItems: {
        where: {
          order: { createdAt: { gte: since }, status: { not: "cancelled" } },
        },
        select: { qty: true, lineTotal: true },
      },
    },
    orderBy: { name: "asc" },
  });

  const unitCounts = items.map((i) =>
    i.orderItems.reduce((acc, oi) => acc + oi.qty, 0),
  );
  const q1 = percentile(unitCounts, 0.25);
  const q3 = percentile(unitCounts, 0.75);

  const suggestions: Suggestion[] = items.map((item, idx) => {
    const unitsSold = unitCounts[idx];
    const revenue =
      Math.round(
        item.orderItems.reduce((acc, oi) => acc + oi.lineTotal, 0) * 100,
      ) / 100;
    const foodCostPct =
      item.price > 0 ? Math.round((item.cost / item.price) * 1000) / 1000 : 1;
    const marginPct = 1 - foodCostPct;

    let action: Suggestion["action"] = "keep";
    let rationale = "Healthy margin and steady sales — hold current price.";
    let suggestedPrice: number | undefined;

    if (foodCostPct > 0.42) {
      action = "raise_price";
      const target = item.cost / 0.35;
      suggestedPrice = Math.min(snapUp(target), snapUp(item.price * 1.15));
      rationale = `Food cost ${(foodCostPct * 100).toFixed(
        0,
      )}% exceeds the 42% ceiling. Raise toward ${money(
        suggestedPrice,
      )} to bring food cost near 35% (capped at +15%).`;
    } else if (unitsSold >= q3 && q3 > 0 && foodCostPct < 0.28) {
      action = "feature";
      rationale = `Top-quartile seller (${unitsSold} units) with ${(
        marginPct * 100
      ).toFixed(0)}% margin — feature on the menu and in promos.`;
    } else if (unitsSold <= q1 && marginPct < 0.6) {
      action = "bundle_or_discount";
      rationale = `Bottom-quartile volume (${unitsSold} units) at ${(
        marginPct * 100
      ).toFixed(0)}% margin — bundle with a popular item or discount 10% to clear.`;
    } else if (unitsSold === 0) {
      action = "review";
      rationale =
        "No sales in the last 14 days — evaluate the recipe, placement, or removal.";
    }

    return {
      itemId: item.id,
      item: item.name,
      category: item.category.name,
      price: item.price,
      cost: item.cost,
      unitsSold,
      revenue,
      foodCostPct,
      action,
      ...(suggestedPrice !== undefined ? { suggestedPrice } : {}),
      rationale,
    };
  });

  const counts = {
    raise: suggestions.filter((s) => s.action === "raise_price").length,
    feature: suggestions.filter((s) => s.action === "feature").length,
    bundleOrDiscount: suggestions.filter(
      (s) => s.action === "bundle_or_discount",
    ).length,
    review: suggestions.filter((s) => s.action === "review").length,
  };

  return {
    summary: `Pricing scan: ${counts.raise} price raise(s), ${counts.feature} to feature, ${counts.bundleOrDiscount} to bundle/discount, ${counts.review} to review across ${suggestions.length} items.`,
    data: {
      windowDays: 14,
      quartiles: { p25: q1, p75: q3 },
      counts,
      suggestions,
    },
  };
}
