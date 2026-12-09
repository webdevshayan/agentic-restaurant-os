import { db } from "@/lib/db";
import { ok } from "@/lib/api";
import { startOfDay, addDays } from "@/lib/format";

export const dynamic = "force-dynamic";

/** Shifts window: ?days=7 (today + next 6) or ?all=1. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const all = params.get("all") === "1";
  const days = Math.min(30, Number(params.get("days") ?? 7));

  const from = startOfDay(new Date());
  const to = addDays(from, all ? 365 : days);

  const shifts = await db.shift.findMany({
    where: { start: { gte: from, lt: to } },
    orderBy: { start: "asc" },
    include: { staff: { select: { id: true, name: true, role: true } } },
  });
  return ok({ shifts });
}
