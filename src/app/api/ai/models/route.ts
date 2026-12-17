/**
 * GET /api/ai/models — the gateway's free chat-model catalog for the BYOK
 * model selector. Public gateway data, cached in-process. Owner-bearer
 * gated (deny-by-default classification + in-route re-check); no BYOK
 * key is required to list models - a key is only required to spend
 * against them.
 */

import { NextResponse } from "next/server";

import { fetchFreeModels } from "@/lib/ai";
import { checkAccess } from "@/lib/api-auth";
import { bad } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  // Owner gate re-checked here in addition to middleware (issue #3): the
  // deny-by-default classification already gates /api/ai/* to the owner
  // credential; the route is the wall, so the credential layer answers
  // before any upstream catalog fetch happens.
  const access = checkAccess("GET", "/api/ai/models", request.headers.get("authorization"), {
    ownerToken: process.env.API_OWNER_TOKEN,
    staffToken: process.env.API_STAFF_TOKEN,
  });
  if (!access.allowed) {
    return bad(
      access.status === 503
        ? "The AI models surface is disabled: API_OWNER_TOKEN is not configured on the server."
        : access.status === 403
          ? "Owner credential required for the AI models surface."
          : "Missing or invalid bearer token.",
      access.status,
    );
  }

  try {
    const models = await fetchFreeModels();

    return NextResponse.json({ models, default: "openrouter/free" });
  } catch {
    return NextResponse.json({ error: "provider_unavailable" }, { status: 502 });
  }
}
