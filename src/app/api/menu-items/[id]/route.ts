import { db } from "@/lib/db";
import { ok, bad, handleError } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Menu management: update price and/or availability of an item. */
export async function PATCH(request: Request, { params }: Params) {
  const { id } = await params;
  try {
    const body = (await request.json()) as {
      price?: number;
      isAvailable?: boolean;
    };

    const data: { price?: number; isAvailable?: boolean } = {};

    if (body.price !== undefined) {
      const price = Number(body.price);
      if (!Number.isFinite(price) || price < 0 || price > 500) {
        return bad("Price must be between 0 and 500.");
      }
      data.price = Math.round(price * 100) / 100;
    }
    if (body.isAvailable !== undefined) {
      data.isAvailable = Boolean(body.isAvailable);
    }
    if (Object.keys(data).length === 0) {
      return bad("Nothing to update — send price and/or isAvailable.");
    }

    const item = await db.menuItem.update({
      where: { id: id },
      data,
    });
    return ok({ item });
  } catch (e) {
    return handleError(e);
  }
}
