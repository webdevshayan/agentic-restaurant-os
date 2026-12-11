/**
 * Pure auth policy for the /api surface (issue #9). No imports so the same
 * decision code runs in Edge middleware, route handlers and tests.
 *
 * Surfaces:
 * - public:  exactly what the three public portals call
 *            (GET /api/health, GET /api/track/[code], GET /api/menu,
 *             GET /api/tables, POST /api/orders, POST /api/reservations)
 * - staff:   operational surfaces (kot, orders reads/patches, reservations
 *            reads/patches, tasks, shifts, inventory, menu-items, reviews,
 *            tables patches) - API_STAFF_TOKEN, owner token also accepted
 * - owner:   business KPIs, agent surfaces, staff list, unknown routes
 *            (deny-by-default) - API_OWNER_TOKEN
 *
 * Unset token = that surface answers 503 (disabled), never open access.
 */

export type SurfaceRole = "public" | "staff" | "owner";

export interface AccessConfig {
  ownerToken?: string;
  staffToken?: string;
}

export interface AccessDecision {
  allowed: boolean;
  status: number;
  role?: SurfaceRole;
}

function isRead(method: string): boolean {
  const m = method.toUpperCase();
  return m === "GET" || m === "HEAD";
}

/** Minimum role required for a method + pathname pair. */
export function classifyRoute(method: string, pathname: string): SurfaceRole {
  const p = pathname.replace(/\/+$/, "") || "/";
  const segments = p.split("/").filter(Boolean);
  // Defensive: the middleware matcher limits us to /api/*, but if matcher
  // config ever drifts, pages and assets must not be blocked.
  if (segments[0] !== "api") return "public";
  // Bare /api and anything unlisted below is owner-gated (deny-by-default
  // for routes added without a classification decision).
  if (segments.length === 1) return "owner";
  const rest = segments.slice(1);
  const head = rest[0];
  switch (head) {
    case "health":
      return isRead(method) && rest.length === 1 ? "public" : "owner";
    case "track":
      return isRead(method) && rest.length === 2 ? "public" : "owner";
    case "menu":
      return isRead(method) && rest.length === 1 ? "public" : "owner";
    case "tables":
      if (rest.length === 1) return isRead(method) ? "public" : "owner";
      return "staff";
    case "orders":
    case "reservations":
      if (rest.length === 1) return method.toUpperCase() === "POST" ? "public" : "staff";
      return "staff";
    case "dashboard":
    case "agents":
    case "staff":
    case "agent":
      return "owner";
    case "kot":
    case "tasks":
    case "shifts":
    case "inventory":
    case "menu-items":
    case "reviews":
      return "staff";
    default:
      return "owner";
  }
}

/**
 * Constant-time string comparison. Length is not hidden (variable-length
 * strings cannot hide length without hashing), but the content comparison
 * accumulates a single XOR difference over the full padded byte range, so
 * byte position and prefix matches leak no timing signal.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  const ab = new TextEncoder().encode(a);
  const bb = new TextEncoder().encode(b);
  const n = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < n; i++) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

function bearerToken(authorization: string | null): string {
  if (!authorization) return "";
  return authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
}

function isSet(v: string | undefined): boolean {
  return typeof v === "string" && v.length > 0;
}

/** Full access decision for one request against one surface. */
export function checkAccess(
  method: string,
  pathname: string,
  authorization: string | null,
  config: AccessConfig,
): AccessDecision {
  const role = classifyRoute(method, pathname);
  if (role === "public") return { allowed: true, status: 200, role: "public" };

  const token = bearerToken(authorization);
  const ownerSet = isSet(config.ownerToken);
  const staffSet = isSet(config.staffToken);
  const ownerOk =
    ownerSet && token !== "" && constantTimeEqual(token, config.ownerToken as string);
  const staffOk =
    staffSet && token !== "" && constantTimeEqual(token, config.staffToken as string);

  if (role === "owner") {
    if (!ownerSet) return { allowed: false, status: 503, role };
    if (ownerOk) return { allowed: true, status: 200, role: "owner" };
    // Authenticated staff hitting an owner surface: known credential,
    // insufficient role - 403, not 401.
    return { allowed: false, status: staffOk ? 403 : 401, role };
  }

  // staff surface: owner token satisfies the gate too (owner >= staff)
  if (!staffSet && !ownerSet) return { allowed: false, status: 503, role };
  if (staffOk || ownerOk) {
    return { allowed: true, status: 200, role: staffOk ? "staff" : "owner" };
  }
  return { allowed: false, status: 401, role };
}
