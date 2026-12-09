"use client";

import { useCallback, useEffect, useState } from "react";
import { ChefHat, Clock, Flame, CheckCheck } from "lucide-react";
import { Badge, Button, Card, EmptyState, ErrorNote, Loading, SectionTitle } from "@/components/ui";
import { KOT_ACTION_LABEL, nextKotStatus, cn } from "@/lib/status";
import { minutesSince, timeLabel } from "@/lib/format";

interface KotItem {
  id: string;
  name: string;
  qty: number;
  notes: string | null;
}

interface ActiveKot {
  id: string;
  ticketNo: string;
  status: string;
  createdAt: string;
  order: {
    id: string;
    code: string;
    type: string;
    customerName: string | null;
    createdAt: string;
    table: { name: string } | null;
    items: KotItem[];
  };
}

interface RecentKot {
  id: string;
  ticketNo: string;
  status: string;
  servedAt: string | null;
  order: {
    code: string;
    type: string;
    table: { name: string } | null;
    items: { name: string; qty: number }[];
  };
}

export default function KitchenPage() {
  const [active, setActive] = useState<ActiveKot[]>([]);
  const [recent, setRecent] = useState<RecentKot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/kot");
      if (!res.ok) throw new Error("Could not load the kitchen queue.");
      const data = (await res.json()) as { active: ActiveKot[]; recent: RecentKot[] };
      setActive(data.active);
      setRecent(data.recent);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the kitchen queue.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const poll = setInterval(load, 10000);
    const tick = setInterval(() => setNow(new Date()), 15000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [load]);

  async function advance(kot: ActiveKot) {
    const next = nextKotStatus(kot.status);
    if (!next) return;
    setBusyId(kot.id);
    try {
      const res = await fetch(`/api/kot/${kot.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error ?? "Transition failed.");
      }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Transition failed.");
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10">
        <Loading text="Loading tickets..." />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-stone-900 sm:text-3xl">
            <ChefHat className="h-7 w-7" aria-hidden /> Kitchen
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            {active.length} active ticket{active.length === 1 ? "" : "s"} ·
            auto-refreshes every 10 seconds
          </p>
        </div>
        <Button variant="secondary" onClick={load}>
          Refresh now
        </Button>
      </header>

      {error ? (
        <div className="mb-4">
          <ErrorNote message={error} onRetry={load} />
        </div>
      ) : null}

      <SectionTitle
        title="Queue (oldest first)"
        subtitle="placed -> preparing -> ready -> served"
      />
      {active.length === 0 ? (
        <EmptyState
          title="No open tickets."
          hint="New orders from the menu page land here instantly."
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {active.map((kot) => {
            const elapsed = minutesSince(kot.createdAt, now);
            const late = elapsed >= 15 && kot.status !== "ready";
            const next = nextKotStatus(kot.status);
            return (
              <li
                key={kot.id}
                className={cn(
                  "rounded-xl border bg-white p-4 shadow-card",
                  late ? "border-red-300" : "border-stone-200",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        "grid h-9 w-9 place-items-center rounded-lg",
                        kot.status === "placed"
                          ? "bg-amber-100 text-amber-800"
                          : kot.status === "preparing"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-emerald-100 text-emerald-800",
                      )}
                    >
                      <Flame className="h-4 w-4" aria-hidden />
                    </span>
                    <div>
                      <p className="font-semibold text-stone-900">{kot.ticketNo}</p>
                      <p className="text-xs text-stone-500">
                        {kot.order.code} ·{" "}
                        {kot.order.type === "dine_in"
                          ? `Table ${kot.order.table?.name ?? "-"}`
                          : "Takeout"}
                      </p>
                    </div>
                  </div>
                  <Badge status={kot.status} />
                </div>

                <p
                  className={cn(
                    "mt-3 flex items-center gap-1.5 text-xs font-medium",
                    late ? "text-red-600" : "text-stone-500",
                  )}
                >
                  <Clock className="h-3.5 w-3.5" aria-hidden />
                  {elapsed} min since ticket ·{" "}
                  {timeLabel(kot.order.createdAt ?? kot.createdAt)}
                </p>

                <ul className="mt-3 max-h-40 space-y-1.5 overflow-y-auto pr-1 scroll-thin">
                  {kot.order.items.map((i) => (
                    <li key={i.id} className="flex justify-between text-sm">
                      <span className="text-stone-800">
                        <span className="font-semibold">{i.qty}x</span> {i.name}
                      </span>
                      {i.notes ? (
                        <span className="text-xs italic text-amber-700">{i.notes}</span>
                      ) : null}
                    </li>
                  ))}
                </ul>

                <div className="mt-4 border-t border-stone-100 pt-3">
                  {next ? (
                    <Button
                      className="w-full"
                      disabled={busyId === kot.id}
                      onClick={() => advance(kot)}
                    >
                      {busyId === kot.id
                        ? "Updating..."
                        : KOT_ACTION_LABEL[next]}
                    </Button>
                  ) : (
                    <p className="text-center text-sm text-stone-400">
                      Served
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-8">
        <SectionTitle title="Recently served" subtitle="Last 8 tickets out the pass" />
        {recent.length === 0 ? (
          <EmptyState title="Nothing served yet today." />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {recent.map((kot) => (
              <li
                key={kot.id}
                className="flex items-center gap-3 rounded-xl border border-stone-200 bg-white p-3.5"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700">
                  <CheckCheck className="h-4 w-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-stone-900">
                    {kot.ticketNo}{" "}
                    <span className="font-normal text-stone-500">
                      · {kot.order.code}
                    </span>
                  </p>
                  <p className="truncate text-xs text-stone-500">
                    {kot.order.items.map((i) => `${i.qty}x ${i.name}`).join(", ")}
                  </p>
                </div>
                <span className="shrink-0 text-xs text-stone-400">
                  {kot.servedAt ? timeLabel(kot.servedAt) : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
