import { db } from "@/lib/db";
import { ok } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Guest reviews (newest first). */
export async function GET() {
  const reviews = await db.review.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return ok({ reviews });
}
