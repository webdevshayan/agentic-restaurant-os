"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Boxes,
  ChefHat,
  ClipboardList,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import {
  Card,
  ErrorNote,
  Loading,
  SectionTitle,
  StatCard,
  Badge,
} from "@/components/ui";
import { dayLabel, money, timeAgo, timeLabel } from "@/lib/format";

interface DashboardData {
  revenueToday: number;
  ordersToday: number;
  avgTicket: number;
  statusCounts: Record<string, number>;
  revenue7d: { date: string; revenue: number; orders: number }[];
  revenue7dTotal: number;
  occupancy: { occupied: number; total: number; pct: number };
  pendingKots: number;
  lowStock: number;
  openTasks: number;
  upcomingToday: number;
  topItems: { name: string; qty: number; revenue: number }[];
  agentFeed: {
    id: string;
    agent: string;
    createdAt: string;
    summary: string;
  }[];
}

const QUICK_LINKS = [
  { href: "/kitchen", label: "Kitchen queue", icon: ChefHat },
  { href: "/staff", label: "Staff hub", icon: ClipboardList },
  { href: "/agents", label: "Agents", icon: Sparkles },
  { href: "/manage", label: "Manage menu, tables & stock", icon: Boxes },
];

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard");
      if (!res.ok) throw new Error("Could not load dashboard data.");
      setData((await res.json()) as DashboardData);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load dashboard data.");
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load]);

  if (error && !data) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10">
        <ErrorNote message={error} onRetry={load} />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10">
        <Loading text="Crunching the numbers..." />
      </div>
    );
  }

  const maxRevenue = Math.max(...data.revenue7d.map((d) => d.revenue), 1);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-stone-900 sm:text-3xl">
          Owner dashboard
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          Live numbers computed from the database. Refreshes every 30 seconds.
        </p>
      </header>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <StatCard
          label="Revenue today"
          value={money(data.revenueToday)}
          sub={`${data.ordersToday} orders`}
        />
        <StatCard label="Avg ticket" value={money(data.avgTicket)} sub="today" />
        <StatCard
          label="Occupancy"
          value={`${data.occupancy.pct}%`}
          sub={`${data.occupancy.occupied}/${data.occupancy.total} tables occupied`}
        />
        <StatCard
          label="Kitchen queue"
          value={String(data.pendingKots)}
          sub="active tickets"
        />
        <StatCard
          label="Low stock"
          value={String(data.lowStock)}
          sub="at/below reorder point"
        />
        <StatCard
          label="Open tasks"
          value={String(data.openTasks)}
          sub={`${data.upcomingToday} reservations remaining today`}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <SectionTitle
            title="Revenue, last 7 days"
            subtitle={`${money(data.revenue7dTotal)} total · ${data.revenue7d.reduce(
              (a, d) => a + d.orders,
              0,
            )} orders`}
          />
          <div className="flex h-44 items-end gap-2 sm:gap-3">
            {data.revenue7d.map((d) => {
              const h = Math.max(4, Math.round((d.revenue / maxRevenue) * 100));
              return (
                <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
                  <div
                    className="flex w-full max-w-[42px] items-end rounded-md bg-stone-800 transition-all"
                    style={{ height: `${h}%` }}
                    title={`${dayLabel(d.date)}: ${money(d.revenue)} (${d.orders} orders)`}
                  />
                  <span className="text-[10px] leading-tight text-stone-500 sm:text-xs">
                    {dayLabel(d.date).split(" ")[0]}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>

        <Card>
          <SectionTitle
            title="Agent actions feed"
            subtitle="Latest runs from the agentic layer"
            right={
              <Link
                href="/agents"
                className="inline-flex items-center gap-1 text-sm font-medium text-stone-700 hover:underline"
              >
                All agents <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            }
          />
          <ul className="max-h-52 space-y-3 overflow-y-auto pr-1 scroll-thin">
            {data.agentFeed.length === 0 ? (
              <li className="text-sm text-stone-500">
                No agent runs yet — trigger one from the Agents page.
              </li>
            ) : (
              data.agentFeed.map((run) => (
                <li key={run.id} className="flex items-start gap-3">
                  <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-stone-100">
                    <Sparkles className="h-4 w-4 text-stone-600" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-medium text-stone-900">{run.agent}</span>
                      <span className="text-xs text-stone-400">
                        {timeAgo(run.createdAt)}
                      </span>
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-sm text-stone-600">
                      {run.summary}
                    </p>
                  </div>
                </li>
              ))
            )}
          </ul>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <SectionTitle
            title="Top sellers, last 7 days"
            subtitle="By units sold"
            right={<TrendingUp className="h-4 w-4 text-stone-400" aria-hidden />}
          />
          {data.topItems.length === 0 ? (
            <p className="text-sm text-stone-500">No sales in the window yet.</p>
          ) : (
            <ul className="space-y-2.5">
              {data.topItems.map((item, i) => (
                <li key={item.name} className="flex items-center gap-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-stone-100 text-xs font-semibold text-stone-600">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm text-stone-800">
                    {item.name}
                  </span>
                  <span className="text-sm font-medium text-stone-900">
                    {item.qty}
                  </span>
                  <span className="hidden w-20 text-right text-sm text-stone-500 sm:block">
                    {money(item.revenue)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <SectionTitle
            title="Today's order pipeline"
            subtitle="Status counts for orders placed today"
            right={<Wallet className="h-4 w-4 text-stone-400" aria-hidden />}
          />
          <div className="flex flex-wrap gap-2">
            {Object.entries(data.statusCounts).length === 0 ? (
              <p className="text-sm text-stone-500">
                No orders yet today — the seed data fills earlier days.
              </p>
            ) : (
              Object.entries(data.statusCounts).map(([status, count]) => (
                <span
                  key={status}
                  className="inline-flex items-center gap-2 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm"
                >
                  <Badge status={status} />
                  <span className="font-semibold text-stone-900">{count}</span>
                </span>
              ))
            )}
          </div>
          <div className="mt-4 border-t border-stone-200 pt-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-stone-400">
              Quick links
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {QUICK_LINKS.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className="flex min-h-[44px] items-center gap-2.5 rounded-lg border border-stone-200 px-3 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-50 hover:text-stone-900"
                >
                  <l.icon className="h-4 w-4 text-stone-500" aria-hidden />
                  {l.label}
                  <ArrowRight className="ml-auto h-3.5 w-3.5 text-stone-400" aria-hidden />
                </Link>
              ))}
            </div>
          </div>
        </Card>
      </div>

      <p className="mt-6 flex items-center gap-2 text-xs text-stone-400">
        <Users className="h-3.5 w-3.5" aria-hidden />
        Occupancy counts tables currently marked occupied. Last refreshed{" "}
        {timeLabel(new Date())}.
      </p>
    </div>
  );
}
