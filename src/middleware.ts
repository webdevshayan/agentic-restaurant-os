import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { checkAccess } from "@/lib/api-auth";

/**
 * Deny-by-default gate for the /api surface (issue #9).
 *
 * Public allowlist (exact calls the three public portals make):
 *   GET /api/health, GET /api/track/[code], GET /api/menu,
 *   GET /api/tables, POST /api/orders, POST /api/reservations
 * Everything else requires a bearer credential:
 *   API_OWNER_TOKEN - owner surfaces (dashboard, agents, agent/runs,
 *                     agent/run, staff) and satisfies staff gates too
 *   API_STAFF_TOKEN - operational surfaces (kot, orders, reservations,
 *                     tasks, shifts, inventory, menu-items, reviews,
 *                     tables patches)
 * Unset token = that surface answers 503 (disabled), never open access.
 * POST /api/agent/run additionally carries a sliding-window rate limit and
 * an hourly AgentRun row cap inside the route handler itself.
 */

export function middleware(request: NextRequest) {
  const decision = checkAccess(
    request.method,
    request.nextUrl.pathname,
    request.headers.get("authorization"),
    {
      ownerToken: process.env.API_OWNER_TOKEN,
      staffToken: process.env.API_STAFF_TOKEN,
    },
  );
  if (decision.allowed) return NextResponse.next();

  const messages: Record<number, string> = {
    401: "Missing or invalid bearer token.",
    403: "Owner credential required for this surface.",
    503: "This API surface is disabled: its bearer token is not configured on the server.",
  };
  return NextResponse.json(
    { error: messages[decision.status] ?? "Request denied." },
    { status: decision.status },
  );
}

export const config = {
  matcher: "/api/:path*",
};
