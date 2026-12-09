/**
 * Order placement service — the automation pipeline that runs on every
 * public order: validate cart -> price from DB -> create order + KOT ->
 * decrement recipe ingredients -> auto-create restock tasks when stock
 * falls past the reorder point. All inside one transaction.
 */

import { db } from "./db";
import { r2 } from "./format";
import { generateCode } from "./ids";

export const TAX_RATE = 0.08;

export interface CartLineInput {
  menuItemId: string;
  qty: number;
  notes?: string;
}

export interface PlaceOrderInput {
  type?: "dine_in" | "takeout";
  tableId?: string | null;
  customerName?: string | null;
  items: CartLineInput[];
}

export class OrderError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function placeOrder(input: PlaceOrderInput) {
  const type = input.type === "dine_in" ? "dine_in" : "takeout";
  const rawItems = Array.isArray(input.items) ? input.items : [];

  if (rawItems.length === 0) {
    throw new OrderError("Cart is empty.");
  }
  if (rawItems.length > 40) {
    throw new OrderError("Cart exceeds the maximum of 40 lines.");
  }

  // Merge duplicate lines and validate quantities.
  const merged = new Map<string, { qty: number; notes?: string }>();
  for (const line of rawItems) {
    const qty = Number(line.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > 20) {
      throw new OrderError("Each line must have a quantity between 1 and 20.");
    }
    const existing = merged.get(line.menuItemId);
    merged.set(line.menuItemId, {
      qty: Math.min(20, (existing?.qty ?? 0) + qty),
      notes: line.notes?.toString().slice(0, 140) || existing?.notes,
    });
  }

  const menuItems = await db.menuItem.findMany({
    where: { id: { in: [...merged.keys()] } },
    include: { recipe: true },
  });

  if (menuItems.length !== merged.size) {
    throw new OrderError("One or more items in the cart no longer exist.", 409);
  }
  const unavailable = menuItems.filter((m) => !m.isAvailable);
  if (unavailable.length > 0) {
    throw new OrderError(
      `Sold out: ${unavailable.map((m) => m.name).join(", ")}.`,
      409,
    );
  }

  // Dine-in requires a real table that is not currently occupied.
  let tableId: string | null = null;
  if (type === "dine_in") {
    if (!input.tableId) {
      throw new OrderError("Dine-in orders must pick a table.");
    }
    const table = await db.restaurantTable.findUnique({
      where: { id: input.tableId },
    });
    if (!table) throw new OrderError("Selected table does not exist.", 409);
    if (table.status === "occupied") {
      throw new OrderError(`Table ${table.name} is currently occupied.`, 409);
    }
    tableId = table.id;
  }

  const lines = [...merged.entries()].map(([menuItemId, v]) => {
    const item = menuItems.find((m) => m.id === menuItemId)!;
    return {
      menuItemId,
      name: item.name,
      qty: v.qty,
      unitPrice: item.price,
      lineTotal: r2(item.price * v.qty),
      notes: v.notes ?? null,
    };
  });

  const subtotal = r2(lines.reduce((acc, l) => acc + l.lineTotal, 0));
  const tax = r2(subtotal * TAX_RATE);
  const total = r2(subtotal + tax);

  const code = await generateCode("ORD");

  const created = await db.$transaction(async (tx) => {
    const order = await tx.order.create({
      data: {
        code,
        type,
        status: "placed",
        tableId,
        customerName: input.customerName?.toString().slice(0, 80) || null,
        subtotal,
        taxRate: TAX_RATE,
        tax,
        total,
        paymentStatus: "unpaid",
        items: {
          create: lines.map((l) => ({
            menuItemId: l.menuItemId,
            name: l.name,
            qty: l.qty,
            unitPrice: l.unitPrice,
            lineTotal: l.lineTotal,
            notes: l.notes,
          })),
        },
        kots: {
          create: {
            ticketNo: `KT-${1001 + (await tx.kot.count())}`,
            status: "placed",
          },
        },
      },
      include: { items: true, kots: true, table: true },
    });

    // Inventory automation: decrement recipe ingredients for every line.
    const usage = new Map<string, number>();
    for (const line of lines) {
      const item = menuItems.find((m) => m.id === line.menuItemId)!;
      for (const recipe of item.recipe) {
        usage.set(
          recipe.inventoryItemId,
          (usage.get(recipe.inventoryItemId) ?? 0) +
            recipe.qtyPerServing * line.qty,
        );
      }
    }

    const restockQueue: { name: string; stockQty: number; parLevel: number; reorderPoint: number; unit: string }[] = [];

    for (const [inventoryItemId, used] of usage) {
      const inv = await tx.inventoryItem.update({
        where: { id: inventoryItemId },
        data: { stockQty: { decrement: Math.round(used * 1000) / 1000 } },
      });
      if (inv.stockQty <= inv.reorderPoint) {
        restockQueue.push({
          name: inv.name,
          stockQty: Math.round(inv.stockQty * 100) / 100,
          parLevel: inv.parLevel,
          reorderPoint: inv.reorderPoint,
          unit: inv.unit,
        });
      }
    }

    // Auto-create restock tasks, one per ingredient (no duplicate open tasks).
    for (const r of restockQueue) {
      const invItem = await tx.inventoryItem.findUnique({
        where: { name: r.name },
      });
      if (!invItem) continue;
      const openTask = await tx.task.findFirst({
        where: { inventoryItemId: invItem.id, status: { in: ["open", "in_progress"] } },
      });
      if (openTask) continue;
      await tx.task.create({
        data: {
          title: `Restock ${r.name}`,
          description: `Auto-created after order ${order.code}: stock fell to ${r.stockQty} ${r.unit}, past the reorder point of ${r.reorderPoint} ${r.unit}. Par level is ${r.parLevel} ${r.unit}.`,
          priority: r.stockQty <= 0 ? "urgent" : "high",
          status: "open",
          source: "system",
          inventoryItemId: invItem.id,
        },
      });
    }

    return order;
  });

  return created;
}
