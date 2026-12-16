/**
 * GET /api/ai/models — the gateway's free chat-model catalog for the BYOK
 * model selector. Public gateway data, cached in-process; no key required to
 * list models (a key is only required to spend against them).
 */

import { NextResponse } from "next/server";

import { fetchFreeModels } from "@/lib/ai";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const models = await fetchFreeModels();

    return NextResponse.json({ models, default: "openrouter/free" });
  } catch {
    return NextResponse.json({ error: "provider_unavailable" }, { status: 502 });
  }
}
