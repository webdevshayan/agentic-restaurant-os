import { db } from "@/lib/db";
import { ok, bad, handleError } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Receive stock (delivery) — set an absolute quantity. */
export async function PATCH(request: Request, { params }: Params) {
  const { id } = await params;
  try {
    const body = (await request.json()) as { stockQty?: number };
    const stockQty = Number(body.stockQty);
    if (!Number.isFinite(stockQty) || stockQty < 0) {
      return bad("stockQty must be a non-negative number.");
    }
    const item = await db.inventoryItem.update({
      where: { id: id },
      data: { stockQty: Math.round(stockQty * 1000) / 1000 },
    });
    return ok({ item });
  } catch (e) {
    return handleError(e);
  }
}
