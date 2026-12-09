"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Check,
  ChefHat,
  CircleDashed,
  PackageCheck,
  Receipt,
  Search,
  Clock,
} from "lucide-react";
import { Card, ErrorNote, Loading, Badge } from "@/components/ui";
import { dateTimeLabel, money, minutesSince, timeLabel } from "@/lib/format";
import { cn, label as humanLabel } from "@/lib/status";

interface TrackOrder {
  kind: "order";
  order: {
    code: string;
    type: string;
    status: string;
    customerName: string | null;
    table: { name: string } | null;
    subtotal: number;
    tax: number;
    total: number;
    paymentStatus: string;
    createdAt: string;
    servedAt: string | null;
    items: { id: string; name: string; qty: number; lineTotal: number }[];
    kot: { ticketNo: string; status: string } | null;
  };
}

interface TrackReservation {
  kind: "reservation";
  reservation: {
    code: string;
    name: string;
    partySize: number;
    dateTime: string;
    status: string;
    notes: string | null;
    table: { name: string; seats: number; zone: string } | null;
    createdAt: string;
  };
}

type TrackData = TrackOrder | TrackReservation;

const ORDER_STEPS = ["placed", "preparing", "ready", "served"];

export default function TrackPage() {
  const params = useParams<{ code: string }>();
  const code = (params.code ?? "").toUpperCase();
  const [data, setData] = useState<TrackData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => new Date());

  async function load() {
    try {
      const res = await fetch(`/api/track/${encodeURIComponent(code)}`);
      const payload = (await res.json()) as TrackData & { error?: string };
      if (!res.ok) {
        setError(payload.error ?? "Nothing found for that code.");
        setData(null);
      } else {
        setData(payload);
        setError("");
      }
    } catch {
      setError("Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!code) return;
    setLoading(true);
    load();
    const poll = setInterval(load, 8000); // live status
    const tick = setInterval(() => setNow(new Date()), 30000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  if (!code) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <Card className="text-center">
          <p className="text-sm text-stone-600">
            Missing a code. Head to{" "}
            <Link href="/track" className="font-medium underline">
              /track
            </Link>{" "}
            to enter one.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
      <header className="mb-6 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900">
            Tracking {code}
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-stone-500">
            <Clock className="h-3.5 w-3.5" aria-hidden /> Live — refreshes every
            few seconds
          </p>
        </div>
        <Link
          href="/track"
          className="text-sm font-medium text-stone-600 underline hover:text-stone-900"
        >
          Different code?
        </Link>
      </header>

      {loading ? (
        <Loading text="Looking up your code..." />
      ) : error ? (
        <div className="space-y-4">
          <ErrorNote message={error} onRetry={load} />
          <SearchHint />
        </div>
      ) : data ? (
        data.kind === "order" ? (
          <OrderTrack order={data.order} now={now} />
        ) : (
          <ReservationTrack reservation={data.reservation} />
        )
      ) : null}
    </div>
  );
}

function SearchHint() {
  return (
    <Card className="text-sm text-stone-600">
      Codes look like <span className="font-mono font-medium">ORD-XXXXXX</span>{" "}
      for orders and <span className="font-mono font-medium">RES-XXXXXX</span>{" "}
      for reservations. Place an{" "}
      <Link href="/menu" className="font-medium underline">
        order
      </Link>{" "}
      or make a{" "}
      <Link href="/reserve" className="font-medium underline">
        reservation
      </Link>{" "}
      to get one.
    </Card>
  );
}

function OrderTrack({ order, now }: { order: TrackOrder["order"]; now: Date }) {
  const stepIdx = ORDER_STEPS.indexOf(order.status);
  const elapsed = minutesSince(order.createdAt, now);

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-400">
              {order.type === "dine_in"
                ? `Dine-in · Table ${order.table?.name ?? "-"}`
                : "Takeout"}
              {order.customerName ? ` · ${order.customerName}` : ""}
            </p>
            <p className="mt-1 text-sm text-stone-500">
              Placed {dateTimeLabel(order.createdAt)}
              {order.status !== "placed" ? ` · ${elapsed} min ago` : ""}
            </p>
          </div>
          <Badge status={order.status} />
        </div>

        <ol className="mt-5 space-y-0" aria-label="Order progress">
          {ORDER_STEPS.map((step, i) => {
            const done = stepIdx >= i && stepIdx !== -1;
            const current = stepIdx === i;
            return (
              <li key={step} className="flex gap-3">
                <div className="flex flex-col items-center">
                  <span
                    className={cn(
                      "grid h-8 w-8 place-items-center rounded-full border-2",
                      done
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-stone-300 bg-white text-stone-400",
                    )}
                  >
                    {step === "placed" ? (
                      <Receipt className="h-4 w-4" aria-hidden />
                    ) : step === "preparing" ? (
                      <ChefHat className="h-4 w-4" aria-hidden />
                    ) : step === "ready" ? (
                      <PackageCheck className="h-4 w-4" aria-hidden />
                    ) : (
                      <Check className="h-4 w-4" aria-hidden />
                    )}
                  </span>
                  {i < ORDER_STEPS.length - 1 ? (
                    <span
                      className={cn(
                        "h-8 w-0.5",
                        stepIdx > i ? "bg-emerald-500" : "bg-stone-200",
                      )}
                      aria-hidden
                    />
                  ) : null}
                </div>
                <div className="pb-6">
                  <p
                    className={cn(
                      "text-sm font-medium",
                      done ? "text-stone-900" : "text-stone-400",
                    )}
                  >
                    {humanLabel(step)}
                    {current ? (
                      <span className="ml-2 text-xs font-normal text-stone-500">
                        (current step)
                      </span>
                    ) : null}
                  </p>
                  <p className="text-xs text-stone-500">
                    {step === "placed"
                      ? "We received your order."
                      : step === "preparing"
                        ? "The kitchen is on it."
                        : step === "ready"
                          ? order.type === "dine_in"
                            ? "Ready — server is bringing it over."
                            : "Ready for pickup at the counter."
                          : "Enjoy! Thank you."}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
        {order.status === "cancelled" ? (
          <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            This order was cancelled. Contact the restaurant if this is
            unexpected.
          </p>
        ) : null}
      </Card>

      <Card>
        <h2 className="mb-3 text-sm font-semibold text-stone-900">
          Items {order.kot ? `· ticket ${order.kot.ticketNo}` : ""}
        </h2>
        <ul className="divide-y divide-stone-100">
          {order.items.map((i) => (
            <li key={i.id} className="flex items-center justify-between py-2 text-sm">
              <span className="text-stone-700">
                {i.qty} x {i.name}
              </span>
              <span className="text-stone-900">{money(i.lineTotal)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-3 space-y-1 border-t border-stone-200 pt-3 text-sm">
          <div className="flex justify-between text-stone-600">
            <dt>Subtotal</dt>
            <dd>{money(order.subtotal)}</dd>
          </div>
          <div className="flex justify-between text-stone-600">
            <dt>Tax</dt>
            <dd>{money(order.tax)}</dd>
          </div>
          <div className="flex justify-between font-semibold text-stone-900">
            <dt>Total</dt>
            <dd>{money(order.total)}</dd>
          </div>
        </dl>
        <p className="mt-3 flex items-center gap-2 text-xs text-stone-500">
          <CircleDashed className="h-3.5 w-3.5" aria-hidden />
          Payment: {humanLabel(order.paymentStatus)}
        </p>
      </Card>
    </div>
  );
}

function ReservationTrack({
  reservation,
}: {
  reservation: TrackReservation["reservation"];
}) {
  const dt = new Date(reservation.dateTime);
  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-stone-900">Reservation</h2>
          <Badge status={reservation.status} />
        </div>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-stone-500">Guest</dt>
            <dd className="font-medium text-stone-900">{reservation.name}</dd>
          </div>
          <div>
            <dt className="text-stone-500">Party size</dt>
            <dd className="font-medium text-stone-900">
              {reservation.partySize}{" "}
              {reservation.partySize === 1 ? "guest" : "guests"}
            </dd>
          </div>
          <div>
            <dt className="text-stone-500">When</dt>
            <dd className="font-medium text-stone-900">
              {dateTimeLabel(dt)} at {timeLabel(dt)}
            </dd>
          </div>
          <div>
            <dt className="text-stone-500">Table</dt>
            <dd className="font-medium text-stone-900">
              {reservation.table
                ? `${reservation.table.name} · ${reservation.table.seats} seats · ${reservation.table.zone}`
                : "Assigned at the door"}
            </dd>
          </div>
        </dl>
        {reservation.notes ? (
          <p className="mt-4 rounded-lg bg-stone-50 p-3 text-sm text-stone-600">
            Note: {reservation.notes}
          </p>
        ) : null}
        <div className="mt-4 border-t border-stone-200 pt-4 text-xs text-stone-500">
          {reservation.status === "confirmed"
            ? "We are holding your table. Show up around your slot time and we will seat you."
            : reservation.status === "seated"
              ? "You are seated — enjoy!"
              : reservation.status === "completed"
                ? "Visit completed. We hope to see you again soon."
                : reservation.status === "cancelled"
                  ? "This reservation was cancelled."
                  : "Marked as a no-show by the host."}
        </div>
      </Card>
    </div>
  );
}
