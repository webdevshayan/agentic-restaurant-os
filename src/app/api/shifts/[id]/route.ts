import { db } from "@/lib/db";
import { ok, bad, handleError } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Shift lifecycle: scheduled | completed | absent. */
export async function PATCH(request: Request, { params }: Params) {
  const { id } = await params;
  try {
    const body = (await request.json()) as { status?: string };
    const status = body.status;
    if (!status || !["scheduled", "completed", "absent"].includes(status)) {
      return bad("status must be scheduled, completed or absent.");
    }
    const shift = await db.shift.update({
      where: { id: id },
      data: { status },
      include: { staff: { select: { id: true, name: true, role: true } } },
    });
    return ok({ shift });
  } catch (e) {
    return handleError(e);
  }
}
