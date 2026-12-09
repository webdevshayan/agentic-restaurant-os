/**
 * table-optimizer — party-size vs table-fit suggestions for confirmed
 * reservations in the next 7 days, plus tight-slot warnings.
 */

import { db } from "../db";
import { addDays, dateTimeLabel } from "../format";

interface TableLite {
  id: string;
  name: string;
  seats: number;
  zone: string;
}

interface Suggestion {
  reservationId: string;
  code: string;
  guest: string;
  partySize: number;
  when: string;
  suggestion: string;
  tableNames: string[];
}

export async function runTableOptimizer() {
  const now = new Date();
  const horizon = addDays(now, 7);

  const reservations = await db.reservation.findMany({
    where: {
      dateTime: { gte: now, lte: horizon },
      status: "confirmed",
    },
    orderBy: { dateTime: "asc" },
    include: { table: true },
  });

  const tables: TableLite[] = await db.restaurantTable.findMany({
    orderBy: { seats: "asc" },
  });

  const suggestions: Suggestion[] = [];
  const slotPressure = new Map<string, { reservations: number; capacity: number }>();

  for (const res of reservations) {
    if (res.table) {
      suggestions.push({
        reservationId: res.id,
        code: res.code,
        guest: res.name,
        partySize: res.partySize,
        when: dateTimeLabel(res.dateTime),
        suggestion: `Already assigned ${res.table.name} (${res.table.seats} seats, ${res.table.zone}) — good fit.`,
        tableNames: [res.table.name],
      });
      continue;
    }

    // Single-table fit: smallest table that holds the party and has no
    // overlapping confirmed reservation within +/- 90 minutes.
    const single = await findFreeTable(res.dateTime, res.partySize);
    if (single) {
      suggestions.push({
        reservationId: res.id,
        code: res.code,
        guest: res.name,
        partySize: res.partySize,
        when: dateTimeLabel(res.dateTime),
        suggestion: `Assign ${single.name} (${single.seats} seats, ${single.zone}) — tightest single-table fit for ${res.partySize}.`,
        tableNames: [single.name],
      });
      continue;
    }

    // Combination fit: two tables in the same zone with minimal wasted seats.
    const combo = await findCombo(res.dateTime, res.partySize);
    if (combo) {
      suggestions.push({
        reservationId: res.id,
        code: res.code,
        guest: res.name,
        partySize: res.partySize,
        when: dateTimeLabel(res.dateTime),
        suggestion: `No single table fits ${res.partySize}. Combine ${combo
          .map((t) => `${t.name} (${t.seats})`)
          .join(" + ")} in the ${combo[0].zone} zone.`,
        tableNames: combo.map((t) => t.name),
      });
    } else {
      suggestions.push({
        reservationId: res.id,
        code: res.code,
        guest: res.name,
        partySize: res.partySize,
        when: dateTimeLabel(res.dateTime),
        suggestion: `No table configuration fits ${res.partySize} in the next 7 days — call the guest to adjust the party or time.`,
        tableNames: [],
      });
    }
  }

  // Slot pressure: confirmed reservations per day vs tables of any size.
  for (const res of reservations) {
    const key = dateTimeLabel(res.dateTime).split(",")[0] ?? "";
    const agg = slotPressure.get(key) ?? { reservations: 0, capacity: tables.length };
    agg.reservations += 1;
    slotPressure.set(key, agg);
  }

  const tightSlots = [...slotPressure.entries()]
    .filter(([, v]) => v.reservations / v.capacity > 0.5)
    .map(([day, v]) => ({
      day,
      reservations: v.reservations,
      tables: v.capacity,
      note: `${v.reservations} bookings against ${v.capacity} tables — expect tight coverage; stagger turns.`,
    }));

  return {
    summary: `${reservations.length} confirmed reservation(s) in the next 7 days; ${suggestions.length} table suggestion(s), ${tightSlots.length} tight slot(s) flagged.`,
    data: { horizonDays: 7, suggestions, tightSlots },
  };
}

async function findFreeTable(
  dateTime: Date,
  partySize: number,
): Promise<TableLite | null> {
  const candidates = await db.restaurantTable.findMany({
    where: { seats: { gte: partySize } },
    orderBy: { seats: "asc" },
  });
  for (const table of candidates) {
    const overlap = await db.reservation.count({
      where: {
        tableId: table.id,
        status: { in: ["confirmed", "seated"] },
        dateTime: {
          gte: new Date(dateTime.getTime() - 90 * 60000),
          lte: new Date(dateTime.getTime() + 90 * 60000),
        },
      },
    });
    if (overlap === 0) {
      return { id: table.id, name: table.name, seats: table.seats, zone: table.zone };
    }
  }
  return null;
}

async function findCombo(
  dateTime: Date,
  partySize: number,
): Promise<TableLite[] | null> {
  const tables = await db.restaurantTable.findMany({
    orderBy: { seats: "asc" },
  });
  let best: TableLite[] | null = null;
  let bestWaste = Number.POSITIVE_INFINITY;
  for (let i = 0; i < tables.length; i++) {
    for (let j = i + 1; j < tables.length; j++) {
      const a = tables[i];
      const b = tables[j];
      if (a.zone !== b.zone) continue;
      const seats = a.seats + b.seats;
      if (seats < partySize) continue;
      const waste = seats - partySize;
      if (waste >= bestWaste) continue;
      const aOverlap = await db.reservation.count({
        where: {
          tableId: a.id,
          status: { in: ["confirmed", "seated"] },
          dateTime: {
            gte: new Date(dateTime.getTime() - 90 * 60000),
            lte: new Date(dateTime.getTime() + 90 * 60000),
          },
        },
      });
      const bOverlap = await db.reservation.count({
        where: {
          tableId: b.id,
          status: { in: ["confirmed", "seated"] },
          dateTime: {
            gte: new Date(dateTime.getTime() - 90 * 60000),
            lte: new Date(dateTime.getTime() + 90 * 60000),
          },
        },
      });
      if (aOverlap === 0 && bOverlap === 0) {
        best = [a, b];
        bestWaste = waste;
      }
    }
  }
  return best;
}
