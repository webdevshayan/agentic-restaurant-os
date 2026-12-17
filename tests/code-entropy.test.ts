/**
 * Crack tests for guest-facing code generation (issue #3, security review).
 *
 * The ORD-/RES- code IS the bearer credential for the public track portal:
 * anyone who holds a code can read that guest's name, order items, totals,
 * KOT timings, or reservation details through GET /api/track/[code]. The
 * suffix therefore must come from a cryptographic random source. V8's
 * Math.random is xorshift128+ - its state is recoverable from a couple of
 * observed outputs, so PRNG-derived codes are enumerable in practice.
 *
 * Pinned here (failing-first on pre-fix code, issue #3):
 *   1. Codes must NOT collapse to a single predictable value when
 *      Math.random is frozen - a frozen PRNG must not freeze the codes.
 *   2. Codes must keep the documented unambiguous alphabet and format.
 *
 * Run: npx tsx --test tests/code-entropy.test.ts (after `npx prisma db push`)
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { generateCode } from "../src/lib/ids";

const CODE_RE = /^(ORD|RES)-[A-HJ-NP-Z2-9]{6}$/;

test("order codes do not collapse under a frozen Math.random", async () => {
  const original = Math.random;
  Math.random = () => 0.5; // frozen PRNG: pre-fix code derives the same 6 symbols every draw
  try {
    const a = await generateCode("ORD");
    const b = await generateCode("ORD");
    assert.notEqual(
      a,
      b,
      "two codes generated under a frozen Math.random must differ - " +
        "if they match, the suffix is Math.random-derived and enumerable",
    );
  } finally {
    Math.random = original;
  }
});

test("reservation codes do not collapse under a frozen Math.random", async () => {
  const original = Math.random;
  Math.random = () => 0.5;
  try {
    const a = await generateCode("RES");
    const b = await generateCode("RES");
    assert.notEqual(a, b, "same frozen-PRNG requirement as order codes");
  } finally {
    Math.random = original;
  }
});

test("codes keep the documented format and are unique across draws", async () => {
  const seen = new Set<string>();
  for (let i = 0; i < 500; i++) {
    const code = await generateCode("ORD");
    assert.match(code, CODE_RE, `code ${code} uses the unambiguous alphabet`);
    seen.add(code);
  }
  // 32^6 space: 500 draws collide with probability ~1e-4 (birthday bound).
  assert.equal(seen.size, 500, "no collisions across 500 live draws");
});
