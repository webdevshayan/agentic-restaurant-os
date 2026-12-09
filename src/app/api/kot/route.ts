import { db } from "@/lib/db";
import { ok, handleError } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Kitchen queue: active KOTs (oldest first) plus a slice of recently served. */
export async function GET() {
  const active = await db.kot.findMany({
    where: { status: { not: "served" } },
    orderBy: { createdAt: "asc" },
    include: {
      order: {
        select: {
          id: true,
          code: true,
          type: true,
          status: true,
          customerName: true,
          createdAt: true,
          table: { select: { name: true } },
          items: {
            select: { id: true, name: true, qty: true, notes: true },
            orderBy: { name: "asc" },
          },
        },
      },
    },
  });

  const recent = await db.kot.findMany({
    where: { status: "served" },
    orderBy: { servedAt: "desc" },
    take: 8,
    include: {
      order: {
        select: {
          code: true,
          type: true,
          table: { select: { name: true } },
          items: { select: { name: true, qty: true } },
        },
      },
    },
  });

  return ok({ active, recent });
}
