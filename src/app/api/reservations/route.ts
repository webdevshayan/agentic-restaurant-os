import { db } from "@/lib/db";
import { ok, bad, handleError } from "@/lib/api";
import { createReservation, ReservationError } from "@/lib/reservations";
import { SlidingWindowLimiter, positiveIntEnv } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Public write rate limit (issue #3): POST /api/reservations is the public
 * booking surface - unbounded writes flood the table and burn the overlap
 * scan. Per-process sliding window (the /api/agent/run pattern), checked
 * BEFORE validation so rejected garbage counts against the window. Own
 * bucket, independent of the orders limiter. Single-process deployment
 * (SQLite); multi-process needs a shared store, out of scope here.
 */
const RESERVATION_MAX_PER_MINUTE = positiveIntEnv(
  process.env.PUBLIC_RESERVATION_MAX_PER_MINUTE,
  10,
);
const RESERVATION_LIMITER = new SlidingWindowLimiter(RESERVATION_MAX_PER_MINUTE, 60 * 1000);

/** Staff view: upcoming reservations. ?days=7 limits the horizon. */
export async function GET(request: Request) {
  try {
    const days = Math.min(60, Number(new URL(request.url).searchParams.get("days") ?? 14));
    const from = new Date();
    from.setHours(0, 0, 0, 0);
    const to = new Date(from.getTime() + days * 24 * 60 * 60000);
    const reservations = await db.reservation.findMany({
      where: { dateTime: { gte: from, lt: to }, status: { not: "cancelled" } },
      orderBy: { dateTime: "asc" },
      include: { table: { select: { name: true, seats: true, zone: true } } },
    });
    return ok({ reservations });
  } catch (e) {
    return handleError(e);
  }
}

/** Public booking — returns a reservation code. */
export async function POST(request: Request) {
  try {
    if (!RESERVATION_LIMITER.tryAcquire()) {
      return bad(
        `Reservation rate limit exceeded (${RESERVATION_MAX_PER_MINUTE} bookings per minute, per process). Retry shortly.`,
        429,
      );
    }
    const body = await request.json();
    const reservation = await createReservation(body);
    return ok(
      {
        reservation: {
          id: reservation.id,
          code: reservation.code,
          name: reservation.name,
          partySize: reservation.partySize,
          dateTime: reservation.dateTime,
          status: reservation.status,
          table: reservation.table
            ? { name: reservation.table.name, seats: reservation.table.seats, zone: reservation.table.zone }
            : null,
        },
        trackUrl: `/track/${reservation.code}`,
      },
      201,
    );
  } catch (e) {
    if (e instanceof ReservationError) return handleError(e);
    return handleError(e);
  }
}
