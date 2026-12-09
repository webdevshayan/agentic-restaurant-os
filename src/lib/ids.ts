import { db } from "./db";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no ambiguous chars

function randomSuffix(length: number): string {
  let out = "";
  for (let i = 0; i < length; i++) {
    out += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  }
  return out;
}

/** Generates a unique human-friendly code like ORD-7KQ2M4. */
export async function generateCode(prefix: "ORD" | "RES"): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = `${prefix}-${randomSuffix(6)}`;
    const exists =
      prefix === "ORD"
        ? await db.order.findUnique({ where: { code } })
        : await db.reservation.findUnique({ where: { code } });
    if (!exists) return code;
  }
  // Practically unreachable; fall back to timestamp-based suffix.
  return `${prefix}-${Date.now().toString(36).toUpperCase().slice(-6)}`;
}
