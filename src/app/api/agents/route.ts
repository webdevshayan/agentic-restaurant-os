import { AGENTS } from "@/lib/agent-catalog";
import { ok } from "@/lib/api";

/** Agent catalog (static metadata — no DB access). */
export async function GET() {
  return ok({ agents: AGENTS });
}
