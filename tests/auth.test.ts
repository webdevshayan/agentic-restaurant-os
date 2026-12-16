/**
 * Auth-gate contract tests for the /api surface (issue #9).
 * Pure-function layer only: no server, no database, no network.
 * Run: npx tsx --test tests/auth.test.ts
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  classifyRoute,
  constantTimeEqual,
  checkAccess,
} from "../src/lib/api-auth";
import {
  SlidingWindowLimiter,
  hourlyRowCap,
} from "../src/lib/rate-limit";

const CFG = { ownerToken: "owner-secret", staffToken: "staff-secret" };

test("public surface: exactly the public portals' calls pass with no credentials", () => {
  const publicCalls: Array<[string, string]> = [
    ["GET", "/api/health"],
    ["GET", "/api/track/ABC123"],
    ["GET", "/api/menu"],
    ["GET", "/api/tables"],
    ["POST", "/api/orders"],
    ["POST", "/api/reservations"],
  ];
  for (const [method, path] of publicCalls) {
    const d = checkAccess(method, path, null, CFG);
    assert.equal(d.allowed, true, `${method} ${path} must be public`);
    assert.equal(d.status, 200);
    assert.equal(d.role, "public");
  }
});

test("public surface is method-sensitive: reads vs mutations", () => {
  assert.equal(classifyRoute("GET", "/api/orders"), "staff");
  assert.equal(classifyRoute("GET", "/api/reservations"), "staff");
  assert.equal(classifyRoute("POST", "/api/tables"), "owner");
  assert.equal(classifyRoute("GET", "/api/menu/nonexistent"), "owner");
  assert.equal(classifyRoute("DELETE", "/api/health"), "owner");
  assert.equal(classifyRoute("GET", "/api/track/extra/deep"), "owner");
});

test("every previously-open route now denies anonymous callers with 401", () => {
  const gated: Array<[string, string]> = [
    ["GET", "/api/dashboard"],
    ["GET", "/api/agents"],
    ["GET", "/api/agent/runs"],
    ["POST", "/api/agent/run"],
    ["GET", "/api/staff"],
    ["GET", "/api/orders"],
    ["PATCH", "/api/orders/1"],
    ["GET", "/api/reservations"],
    ["PATCH", "/api/reservations/1"],
    ["GET", "/api/kot"],
    ["PATCH", "/api/kot/1"],
    ["GET", "/api/tasks"],
    ["PATCH", "/api/tasks/1"],
    ["GET", "/api/shifts"],
    ["PATCH", "/api/shifts/1"],
    ["GET", "/api/inventory"],
    ["PATCH", "/api/inventory/1"],
    ["PATCH", "/api/menu-items/1"],
    ["GET", "/api/reviews"],
    ["PATCH", "/api/tables/1"],
  ];
  for (const [method, path] of gated) {
    const d = checkAccess(method, path, null, CFG);
    assert.equal(d.allowed, false, `${method} ${path} must not be anonymous`);
    assert.equal(d.status, 401, `${method} ${path} must answer 401 anonymous`);
  }
});

test("wrong or malformed bearer token answers 401", () => {
  assert.equal(checkAccess("GET", "/api/dashboard", "Bearer wrong", CFG).status, 401);
  assert.equal(checkAccess("GET", "/api/dashboard", "Basic abc", CFG).status, 401);
  assert.equal(checkAccess("GET", "/api/dashboard", "Bearer", CFG).status, 401);
  assert.equal(checkAccess("GET", "/api/dashboard", "", CFG).status, 401);
});

test("staff credential opens operational surfaces, never owner surfaces", () => {
  const staffRoutes: Array<[string, string]> = [
    ["GET", "/api/orders"],
    ["PATCH", "/api/orders/1"],
    ["GET", "/api/kot"],
    ["PATCH", "/api/kot/1"],
    ["GET", "/api/tasks"],
    ["GET", "/api/shifts"],
    ["GET", "/api/inventory"],
    ["PATCH", "/api/menu-items/1"],
    ["GET", "/api/reviews"],
  ];
  for (const [method, path] of staffRoutes) {
    const d = checkAccess(method, path, "Bearer staff-secret", CFG);
    assert.equal(d.allowed, true, `${method} ${path} must open with staff token`);
    assert.equal(d.role, "staff");
  }
  for (const path of ["/api/dashboard", "/api/agents", "/api/agent/runs", "/api/staff"]) {
    const d = checkAccess("GET", path, "Bearer staff-secret", CFG);
    assert.equal(d.allowed, false, `${path} must stay owner-only`);
    assert.equal(d.status, 403);
  }
  const run = checkAccess("POST", "/api/agent/run", "Bearer staff-secret", CFG);
  assert.equal(run.allowed, false);
  assert.equal(run.status, 403);
});

test("owner credential opens owner and staff surfaces", () => {
  assert.equal(
    checkAccess("GET", "/api/dashboard", "Bearer owner-secret", CFG).allowed,
    true,
  );
  assert.equal(
    checkAccess("POST", "/api/agent/run", "Bearer owner-secret", CFG).role,
    "owner",
  );
  assert.equal(
    checkAccess("GET", "/api/kot", "Bearer owner-secret", CFG).allowed,
    true,
  );
});

test("unset tokens disable surfaces with 503, never open access", () => {
  const empty = {};
  assert.equal(checkAccess("GET", "/api/dashboard", null, empty).status, 503);
  assert.equal(checkAccess("GET", "/api/dashboard", "Bearer owner-secret", empty).status, 503);
  assert.equal(checkAccess("GET", "/api/kot", null, empty).status, 503);
  // staff-only config: staff surfaces work, owner stays disabled
  const staffOnly = { staffToken: "staff-secret" };
  assert.equal(checkAccess("GET", "/api/kot", "Bearer staff-secret", staffOnly).allowed, true);
  assert.equal(checkAccess("GET", "/api/dashboard", "Bearer staff-secret", staffOnly).status, 503);
  // owner-only config: owner opens staff surfaces, anonymous stays out
  const ownerOnly = { ownerToken: "owner-secret" };
  assert.equal(checkAccess("GET", "/api/kot", "Bearer owner-secret", ownerOnly).allowed, true);
  assert.equal(checkAccess("GET", "/api/kot", null, ownerOnly).status, 401);
});

test("deny-by-default: unknown api paths and bare /api require owner", () => {
  assert.equal(classifyRoute("GET", "/api"), "owner");
  assert.equal(classifyRoute("GET", "/api/unknown-future-route"), "owner");
  assert.equal(checkAccess("GET", "/api/unknown-future-route", null, CFG).status, 401);
});

test("non-api paths stay public (middleware matcher drift safety)", () => {
  assert.equal(classifyRoute("GET", "/menu"), "public");
  assert.equal(classifyRoute("GET", "/"), "public");
});

test("constantTimeEqual: correct on equal, unequal, length mismatch", () => {
  assert.equal(constantTimeEqual("abc", "abc"), true);
  assert.equal(constantTimeEqual("abc", "abd"), false);
  assert.equal(constantTimeEqual("abc", "abcd"), false);
  assert.equal(constantTimeEqual("", ""), true);
  assert.equal(constantTimeEqual("", "a"), false);
});

test("trailing slashes normalize before classification", () => {
  assert.equal(classifyRoute("GET", "/api/menu/"), "public");
  assert.equal(classifyRoute("GET", "/api/orders/"), "staff");
  assert.equal(classifyRoute("POST", "/api/orders/"), "public");
});

test("agent/run sliding-window limiter: caps within window, releases after", () => {
  let clock = 0;
  const limiter = new SlidingWindowLimiter(3, 3_600_000, () => clock);
  assert.equal(limiter.tryAcquire(), true);
  assert.equal(limiter.tryAcquire(), true);
  assert.equal(limiter.tryAcquire(), true);
  assert.equal(limiter.tryAcquire(), false);
  clock += 3_600_001;
  assert.equal(limiter.tryAcquire(), true);
});

test("agent/run hourly DB row cap: 429 past cap, fail-closed on misconfig", () => {
  assert.equal(hourlyRowCap(0, 60).allowed, true);
  assert.equal(hourlyRowCap(59, 60).allowed, true);
  assert.equal(hourlyRowCap(60, 60).allowed, false);
  assert.equal(hourlyRowCap(60, 60).status, 429);
  assert.equal(hourlyRowCap(0, 0).allowed, false);
  assert.equal(hourlyRowCap(0, Number.NaN).allowed, false);
});
