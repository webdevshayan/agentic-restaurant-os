/** Small helpers for JSON route handlers. */

import { NextResponse } from "next/server";

export function ok(data: unknown, init?: number) {
  return NextResponse.json(data, { status: init ?? 200 });
}

export function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

/** Wraps a handler so thrown OrderError/ReservationError become clean 4xxs. */
export function handleError(e: unknown) {
  const err = e as { message?: string; status?: number };
  const status = typeof err?.status === "number" ? err.status : 500;
  const message = err?.message ?? "Unexpected server error.";
  if (status >= 500) console.error("[api]", e);
  return bad(message, status);
}
