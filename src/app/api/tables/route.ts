import { db } from "@/lib/db";
import { ok } from "@/lib/api";

export const dynamic = "force-dynamic";

/** List tables. ?status=available filters (used by the public menu for dine-in). */
export async function GET(request: Request) {
  const status = new URL(request.url).searchParams.get("status");
  const tables = await db.restaurantTable.findMany({
    where: status ? { status } : undefined,
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      seats: true,
      zone: true,
      status: true,
    },
  });
  return ok({ tables });
}
