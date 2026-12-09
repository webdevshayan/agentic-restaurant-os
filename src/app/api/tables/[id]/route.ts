import { db } from "@/lib/db";
import { ok, bad, handleError } from "@/lib/api";
import { TABLE_STATUSES } from "@/lib/status";

export const dynamic = "force-dynamic";

type Params = { params: { id: string } };

/** Floor management: set table status. */
export async function PATCH(request: Request, { params }: Params) {
  try {
    const body = (await request.json()) as { status?: string };
    const status = body.status;
    if (!status || !TABLE_STATUSES.includes(status as never)) {
      return bad(`status must be one of: ${TABLE_STATUSES.join(", ")}`);
    }
    const table = await db.restaurantTable.update({
      where: { id: params.id },
      data: { status },
    });
    return ok({ table });
  } catch (e) {
    return handleError(e);
  }
}
