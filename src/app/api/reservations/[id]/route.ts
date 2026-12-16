import { db } from "@/lib/db";
import { ok, bad, handleError } from "@/lib/api";
import { RESERVATION_STATUSES } from "@/lib/status";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Update reservation status (seated / completed / cancelled / no_show). */
export async function PATCH(request: Request, { params }: Params) {
  const { id } = await params;
  try {
    const body = (await request.json()) as { status?: string };
    const status = body.status;
    if (!status || !RESERVATION_STATUSES.includes(status as never)) {
      return bad(`status must be one of: ${RESERVATION_STATUSES.join(", ")}`);
    }
    const reservation = await db.reservation.update({
      where: { id: id },
      data: { status },
      include: { table: { select: { name: true } } },
    });
    return ok({ reservation });
  } catch (e) {
    return handleError(e);
  }
}
