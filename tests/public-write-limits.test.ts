/**
 * Crack tests for public write surfaces (issue #3, security review).
 *
 * POST /api/orders and POST /api/reservations are the two public mutations
 * (deny-by-default allowlist, issue #9 gate). Pre-fix, neither carries any
 * rate limit: a bot can flood the orders pipeline (KOT + inventory
 * decrement + restock-task churn) and the reservations table with
 * unbounded garbage. Issue #3 asks for a rate-limit-or-proof-of-work
 * proposal shipped completely, not half-shipped - the fix is a per-process
 * sliding-window limit (the same SlidingWindowLimiter pattern the
 * /api/agent/run dispatcher already uses) checked BEFORE any validation or
 * database work, so garbage costs the attacker nothing and buys nothing.
 *
 * The tests hammer each route with INVALID bodies only (400-path), so no
 * rows are written and no fixtures are needed - the limiter must count
 * rejected attempts too, or a bot gets free validation probes.
 *
 * Also pinned: the /api/ai/assist and /api/ai/models handlers must answer
 * the owner gate BEFORE the BYOK layer / catalog fetch (the middleware is
 * the perimeter, the route is the wall - same contract the commerce repo's
 * api-allowlist states and the agent/run dispatcher already implements
 * in-route). Pre-fix, /api/ai/assist answers an anonymous caller with the
 * BYOK 401 - the wrong layer answers.
 *
 * Run: npx tsx --test tests/public-write-limits.test.ts
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { POST as postOrder } from "../src/app/api/orders/route";
import { POST as postReservation } from "../src/app/api/reservations/route";
import { POST as postAssist } from "../src/app/api/ai/assist/route";
import { GET as getModels } from "../src/app/api/ai/models/route";

function jsonPost(url: string, body: unknown): Request {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function statuses(reqs: Request[], handler: (r: Request) => Promise<Response>): Promise<number[]> {
  const settled = await Promise.allSettled(reqs.map((r) => handler(r)));
  return settled.map((s) => {
    if (s.status === "rejected") throw new Error(`handler threw: ${String(s.reason)}`);
    return s.value.status;
  });
}

test("orders route rate-limits public writes before validation", async () => {
  // Empty cart -> 400 "Cart is empty." pre-fix, every time, forever.
  const reqs = Array.from({ length: 31 }, () => jsonPost("http://localhost/api/orders", { items: [] }));
  const codes = await statuses(reqs, postOrder);
  const allowed = codes.filter((c) => c === 400).length;
  assert.equal(
    codes[codes.length - 1],
    429,
    "the 31st public order POST in the window must be rate-limited",
  );
  assert.equal(allowed, 30, "exactly the first 30 POSTs answer validation (400)");
});

test("reservations limiter is independent of the orders limiter", async () => {
  // The orders bucket was exhausted by the previous test; one reservation
  // POST must still reach validation (400) on its own bucket.
  const res = await postReservation(
    jsonPost("http://localhost/api/reservations", { name: "", phone: "", partySize: 0 }),
  );
  assert.notEqual(res.status, 429, "reservation writes must not share the orders bucket");
  assert.equal(res.status, 400);
});

test("reservations route rate-limits public writes before validation", async () => {
  // name "" -> ReservationError 400 pre-fix, every time, forever.
  const reqs = Array.from(
    { length: 10 },
    () => jsonPost("http://localhost/api/reservations", { name: "", phone: "", partySize: 0 }),
  );
  const codes = await statuses(reqs, postReservation);
  assert.equal(
    codes[codes.length - 1],
    429,
    "the 10-per-minute reservation bucket must close on the 11th POST overall",
  );
  assert.equal(codes.filter((c) => c === 429).length, 1, "exactly the last POST is limited (bucket had 1 used)");
});

test("ai assist answers the owner gate before the BYOK gate", async () => {
  process.env.API_OWNER_TOKEN = "test-owner-token";
  try {
    const res = await postAssist(
      new Request("http://localhost/api/ai/assist", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ agent: "demand-forecast" }),
      }),
    );
    const body = (await res.json()) as { error?: string };
    assert.equal(
      body.error,
      "Missing or invalid bearer token.",
      "an anonymous caller must hit the owner credential layer, not the BYOK layer",
    );
    assert.equal(res.status, 401);
  } finally {
    delete process.env.API_OWNER_TOKEN;
  }
});

test("ai models answers the owner gate before the catalog fetch", async () => {
  process.env.API_OWNER_TOKEN = "test-owner-token";
  try {
    const res = await getModels(
      new Request("http://localhost/api/ai/models", { method: "GET" }),
    );
    const body = (await res.json()) as { error?: string };
    assert.equal(
      body.error,
      "Missing or invalid bearer token.",
      "model listing is owner-gated by classification (deny-by-default); the route must answer that layer first",
    );
    assert.equal(res.status, 401);
  } finally {
    delete process.env.API_OWNER_TOKEN;
  }
});
