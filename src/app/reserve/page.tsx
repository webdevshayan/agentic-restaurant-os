"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CalendarCheck, Check } from "lucide-react";
import { Button, Card, ErrorNote } from "@/components/ui";
import { slotLabel, dayLabel, addDays } from "@/lib/format";
import { cn } from "@/lib/status";

const LUNCH_SLOTS = ["12:00", "12:30", "13:00", "13:30", "14:00"];
const DINNER_SLOTS = ["17:30", "18:00", "18:30", "19:00", "19:30", "20:00", "20:30"];

interface PlacedReservation {
  code: string;
  name: string;
  partySize: number;
  dateTime: string;
  table: { name: string; seats: number; zone: string } | null;
}

export default function ReservePage() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [partySize, setPartySize] = useState(2);
  const [dayOffset, setDayOffset] = useState(0);
  const [slot, setSlot] = useState("19:00");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [placed, setPlaced] = useState<PlacedReservation | null>(null);

  const days = useMemo(() => {
    const today = new Date();
    return Array.from({ length: 14 }, (_, i) => addDays(today, i));
  }, []);

  const slots = [...LUNCH_SLOTS, ...DINNER_SLOTS];
  const selectedDay = days[dayOffset] ?? new Date();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const [h, m] = slot.split(":").map(Number);
      const dt = new Date(selectedDay);
      dt.setHours(h, m, 0, 0);
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone,
          partySize,
          dateTime: dt.toISOString(),
          notes: notes || null,
        }),
      });
      const data = (await res.json()) as {
        reservation?: PlacedReservation;
        error?: string;
      };
      if (!res.ok || !data.reservation) {
        throw new Error(data.error ?? "Could not create the reservation.");
      }
      setPlaced(data.reservation);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the reservation.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-stone-900 sm:text-3xl">
          Reserve a table
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          Pick a slot and we&apos;ll auto-assign the tightest table that fits
          your party. You&apos;ll get a code to track the booking.
        </p>
      </header>

      {placed ? (
        <Card className="border-emerald-300 bg-emerald-50">
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-emerald-600 text-white">
              <Check className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <p className="font-semibold text-emerald-900">
                Booked — your code is {placed.code}
              </p>
              <p className="mt-1 text-sm text-emerald-800">
                {placed.name} · party of {placed.partySize} ·{" "}
                {dayLabel(new Date(placed.dateTime))} at{" "}
                {slotLabel(
                  `${String(new Date(placed.dateTime).getHours()).padStart(2, "0")}:${String(
                    new Date(placed.dateTime).getMinutes(),
                  ).padStart(2, "0")}`,
                )}
                {placed.table
                  ? ` · Table ${placed.table.name} (${placed.table.seats} seats, ${placed.table.zone})`
                  : " · table assigned at the door"}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  href={`/track/${placed.code}`}
                  className="inline-flex min-h-[40px] items-center rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-600"
                >
                  Track reservation
                </Link>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setPlaced(null);
                    setNotes("");
                  }}
                >
                  Book another
                </Button>
              </div>
            </div>
          </div>
        </Card>
      ) : (
        <Card>
          <form onSubmit={submit} className="space-y-5">
            {error ? <ErrorNote message={error} /> : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-stone-700">Name</span>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Who is the booking for?"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm"
                  maxLength={60}
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-stone-700">Phone</span>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 555 0100"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm"
                  maxLength={24}
                />
              </label>
            </div>

            <fieldset>
              <legend className="mb-1.5 text-sm font-medium text-stone-700">
                Party size
              </legend>
              <div className="flex flex-wrap gap-2">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setPartySize(n)}
                    className={cn(
                      "h-11 w-11 rounded-lg border text-sm font-medium transition-colors",
                      partySize === n
                        ? "border-stone-900 bg-stone-900 text-white"
                        : "border-stone-300 bg-white text-stone-700 hover:bg-stone-100",
                    )}
                    aria-pressed={partySize === n}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-stone-500">
                Parties larger than 8: book twice or note it below and the host
                will arrange a combination.
              </p>
            </fieldset>

            <fieldset>
              <legend className="mb-1.5 text-sm font-medium text-stone-700">
                Day
              </legend>
              <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                {days.map((d, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setDayOffset(i)}
                    className={cn(
                      "min-h-[44px] shrink-0 rounded-lg border px-3 py-2 text-sm transition-colors",
                      dayOffset === i
                        ? "border-stone-900 bg-stone-900 text-white"
                        : "border-stone-300 bg-white text-stone-700 hover:bg-stone-100",
                    )}
                    aria-pressed={dayOffset === i}
                  >
                    {i === 0 ? "Today" : dayLabel(d)}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="mb-1.5 text-sm font-medium text-stone-700">
                Time
              </legend>
              <div className="flex flex-wrap gap-2">
                {slots.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSlot(s)}
                    className={cn(
                      "min-h-[40px] rounded-lg border px-3.5 py-2 text-sm transition-colors",
                      slot === s
                        ? "border-stone-900 bg-stone-900 text-white"
                        : "border-stone-300 bg-white text-stone-700 hover:bg-stone-100",
                    )}
                    aria-pressed={slot === s}
                  >
                    {slotLabel(s)}
                  </button>
                ))}
              </div>
            </fieldset>

            <label className="block text-sm">
              <span className="mb-1 block font-medium text-stone-700">
                Notes (optional)
              </span>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                maxLength={240}
                placeholder="Birthday, allergies, window seat..."
                className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm"
              />
            </label>

            <Button type="submit" className="w-full" disabled={submitting}>
              <CalendarCheck className="h-4 w-4" aria-hidden />
              {submitting ? "Booking..." : "Confirm reservation"}
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
}
