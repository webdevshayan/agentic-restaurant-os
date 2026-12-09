/**
 * inventory-reorder — flags ingredients at/below par or below reorder point
 * and computes reorder quantities with a lead-time consumption buffer.
 * Formula: reorderQty = par - stock + (par / 7) * leadTimeDays, rounded up.
 */

import { db } from "../db";
import { money } from "../format";

export async function runInventoryReorder() {
  const items = await db.inventoryItem.findMany({
    orderBy: { name: "asc" },
  });

  const actions = items.map((item) => {
    const buffer = (item.parLevel / 7) * item.leadTimeDays;
    const reorderQty =
      item.stockQty < item.parLevel
        ? Math.ceil(item.parLevel - item.stockQty + buffer)
        : 0;
    const severity =
      item.stockQty <= 0
        ? "critical"
        : item.stockQty <= item.reorderPoint
          ? "high"
          : "normal";
    return {
      itemId: item.id,
      item: item.name,
      unit: item.unit,
      stockQty: item.stockQty,
      parLevel: item.parLevel,
      reorderPoint: item.reorderPoint,
      leadTimeDays: item.leadTimeDays,
      severity,
      reorderQty,
      estCost: Math.round(reorderQty * item.costPerUnit * 100) / 100,
      belowReorderPoint: item.stockQty <= item.reorderPoint,
    };
  });

  const needed = actions.filter((a) => a.reorderQty > 0);
  const belowPoint = actions.filter((a) => a.belowReorderPoint).length;
  const totalSpend =
    Math.round(needed.reduce((acc, a) => acc + a.estCost, 0) * 100) / 100;

  return {
    summary: `${needed.length} of ${actions.length} ingredients at/below par (${belowPoint} past reorder point). Suggested buy list totals ${money(
      totalSpend,
    )}.`,
    data: {
      totalItems: actions.length,
      belowReorderPoint: belowPoint,
      estimatedSpend: totalSpend,
      actions: needed,
      allLevels: actions,
    },
  };
}
