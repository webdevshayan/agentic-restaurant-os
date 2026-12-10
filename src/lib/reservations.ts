/**
 * Reservation service — validates the booking, auto-assigns the tightest
 * table that fits the party (no +/- 90 min overlap), and issues a code.
 *
 * Concurrency (issue #2): the overlap check and the insert run inside ONE
 * interactive transaction behind a process-level write mutex, so the
 * check-then-write sequence is serializable. Two concurrent creates can no
 * longer both observe an empty slot and double-book the same table.
 * SQLite permits exactly one writer at a time — the mutex matches that
 * engine model and additionally avoids SQLITE_BUSY contention when
 * parallel POST /api/reservations requests arrive.
 */

import { db } from "./db";
import { generateCode } from "./ids";

export class ReservationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const BUFFER_MIN = 90;

// Process-level write mutex: reservation inserts are serialized through one
// promise chain. The chain never rejects — a failed write must not poison
// the writers queued behind it.
let reservationWriteQueue: Promise<unknown> = Promise.resolve();
function serializedWrite<T>(fn: () => Promise<T>): Promise<T> {
  const run = reservationWriteQueue.then(fn, fn);
  reservationWriteQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export async function createReservation(input: {
  name?: unknown;
  phone?: unknown;
  partySize?: unknown;
  dateTime?: unknown;
  notes?: unknown;
}) {
  const name = typeof input.name === "string" ? input.name.trim().slice(0, 80) : "";
  const phone = typeof input.phone === "string" ? input.phone.trim().slice(0, 24) : "";
  const partySize = Number(input.partySize);
  const notes =
    typeof input.notes === "string" && input.notes.trim().length > 0
      ? input.notes.trim().slice(0, 240)
      : null;

  if (name.length < 2) throw new ReservationError("Guest name is required.");
  if (phone.length < 5) throw new ReservationError("A contact phone number is required.");
  if (!Number.isInteger(partySize) || partySize < 1 || partySize > 12) {
    throw new ReservationError("Party size must be between 1 and 12.");
  }

  const dateTime = new Date(
    typeof input.dateTime === "string" || typeof input.dateTime === "number"
      ? input.dateTime
      : NaN,
  );
  if (Number.isNaN(dateTime.getTime())) {
    throw new ReservationError("Pick a valid date and time.");
  }
  const now = new Date();
  if (dateTime.getTime() < now.getTime() - 5 * 60000) {
    throw new ReservationError("Reservations must be in the future.");
  }
  const maxAhead = now.getTime() + 60 * 24 * 60 * 60000;
  if (dateTime.getTime() > maxAhead) {
    throw new ReservationError("Reservations can be at most 60 days ahead.");
  }

  const reservation = await serializedWrite(() =>
    db.$transaction(async (tx) => {
      // Tightest fit: smallest table with enough seats and no overlapping
      // booking — re-checked against the SAME transaction that inserts, so
      // a committed booking cannot slip in between the check and the write.
      const candidates = await tx.restaurantTable.findMany({
        where: { seats: { gte: partySize } },
        orderBy: { seats: "asc" },
      });

      let tableId: string | null = null;
      for (const table of candidates) {
        const overlap = await tx.reservation.count({
          where: {
            tableId: table.id,
            status: { in: ["confirmed", "seated"] },
            dateTime: {
              gte: new Date(dateTime.getTime() - BUFFER_MIN * 60000),
              lte: new Date(dateTime.getTime() + BUFFER_MIN * 60000),
            },
          },
        });
        if (overlap === 0) {
          tableId = table.id;
          break;
        }
      }

      const code = await generateCode("RES", tx);
      return tx.reservation.create({
        data: {
          code,
          name,
          phone,
          partySize,
          dateTime,
          status: "confirmed",
          tableId,
          notes,
        },
        include: { table: true },
      });
    }),
  );

  return reservation;
}
