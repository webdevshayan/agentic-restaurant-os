import { db } from "@/lib/db";
import { ok } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Inventory levels with recipe usage links. */
export async function GET() {
  const items = await db.inventoryItem.findMany({
    orderBy: { name: "asc" },
    include: {
      _count: { select: { recipeItems: true } },
    },
  });
  return ok({ items });
}
