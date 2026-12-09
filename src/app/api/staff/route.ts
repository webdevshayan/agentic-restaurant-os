import { db } from "@/lib/db";
import { ok } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Staff roster with current tasks and shifts (for the staff dashboard). */
export async function GET() {
  const staff = await db.staff.findMany({
    orderBy: { name: "asc" },
    include: {
      shifts: {
        where: {
          start: {
            gte: (() => {
              const d = new Date();
              d.setHours(0, 0, 0, 0);
              return d;
            })(),
          },
        },
        orderBy: { start: "asc" },
      },
      tasks: { where: { status: { in: ["open", "in_progress"] } } },
    },
  });
  return ok({ staff });
}
