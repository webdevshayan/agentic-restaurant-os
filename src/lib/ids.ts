import { randomInt } from "node:crypto";

import { db } from "./db";
import type { Prisma } from "@prisma/client";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no ambiguous chars

/**
 * Cryptographic suffix (issue #3): the guest-facing code IS the bearer
 * credential for the public track portal, so it must be unguessable.
 * Math.random is V8's xorshift128+ - its internal state is recoverable
 * from a couple of observed outputs, making PRNG-derived codes enumerable.
 * randomInt is OS-seeded CSPRNG; no bias with an exclusive upper bound.
 */
function randomSuffix(length: number): string {
  let out = "";
  for (let i = 0; i < length; i++) {
    out += ALPHABET[randomInt(0, ALPHABET.length)];
  }
  return out;
}

/**
 * Generates a unique human-friendly code like ORD-7KQ2M4.
 * Pass a transaction client to run the uniqueness check on the same
 * transaction that inserts the row (issue #2 — reservation creates).
 */
export async function generateCode(
  prefix: "ORD" | "RES",
  client: Prisma.TransactionClient = db,
): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = `${prefix}-${randomSuffix(6)}`;
    const exists =
      prefix === "ORD"
        ? await client.order.findUnique({ where: { code } })
        : await client.reservation.findUnique({ where: { code } });
    if (!exists) return code;
  }
  // Practically unreachable; fall back to timestamp-based suffix.
  return `${prefix}-${Date.now().toString(36).toUpperCase().slice(-6)}`;
}
