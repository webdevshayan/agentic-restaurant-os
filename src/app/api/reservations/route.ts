import { db } from "@/lib/db";
import { ok, handleError } from "@/lib/api";
import { createReservation, ReservationError } from "@/lib/reservations";

export const dynamic = "force-dynamic";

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
