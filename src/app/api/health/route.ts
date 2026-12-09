import { db } from "@/lib/db";
import { ok } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  await db.$queryRaw`SELECT 1`;
  return ok({ ok: true, service: "agentic-restaurant-os", time: new Date().toISOString() });
}
