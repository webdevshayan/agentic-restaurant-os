"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ClipboardList, Cog, CalendarDays, RefreshCw } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorNote,
  Loading,
  PriorityBadge,
  SectionTitle,
} from "@/components/ui";
import { dateTimeLabel, dayLabel, timeLabel, timeAgo } from "@/lib/format";
import { cn, label as humanLabel } from "@/lib/status";

interface Shift {
  id: string;
  start: string;
  end: string;
  zone: string | null;
  status: string;
  staff: { id: string; name: string; role: string };
}

interface Task {
  id: string;
  title: string;
  description: string | null;
  priority: string;
  status: string;
  source: string;
  createdAt: string;
  completedAt: string | null;
  assignee: { id: string; name: string; role: string } | null;
  inventoryItem: { name: string; unit: string } | null;
}

const PRIORITY_RANK: Record<string, number> = {
  urgent: 0,
  high: 1,
  normal: 2,
  low: 3,
};

export default function StaffPage() {
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [taskFilter, setTaskFilter] = useState<"open" | "done">("open");
  const [now, setNow] = useState(() => new Date());

  const load = useCallback(async () => {
    try {
      const [shiftRes, taskRes] = await Promise.all([
        fetch("/api/shifts?days=7"),
        fetch(`/api/tasks?status=${taskFilter === "open" ? "all" : "all"}`),
      ]);
      if (!shiftRes.ok || !taskRes.ok) throw new Error("Could not load staff data.");
      const shiftData = (await shiftRes.json()) as { shifts: Shift[] };
      const taskData = (await taskRes.json()) as { tasks: Task[] };
      setShifts(shiftData.shifts);
      setTasks(taskData.tasks);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load staff data.");
    } finally {
      setLoading(false);
    }
  }, [taskFilter]);

  useEffect(() => {
    setLoading(true);
    load();
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, [load]);

  const shiftsByDay = useMemo(() => {
    const map = new Map<string, Shift[]>();
    for (const s of shifts) {
      const key = dayLabel(new Date(s.start));
      map.set(key, [...(map.get(key) ?? []), s]);
    }
    return [...map.entries()];
  }, [shifts]);

  const visibleTasks = useMemo(() => {
    const filtered =
      taskFilter === "open"
        ? tasks.filter((t) => t.status !== "done")
        : tasks.filter((t) => t.status === "done");
    return filtered.sort(
      (a, b) =>
        (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9) ||
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [tasks, taskFilter]);

  async function updateTask(task: Task, status: "open" | "in_progress" | "done") {
    setBusyId(task.id);
    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error ?? "Update failed.");
      }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Update failed.");
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10">
        <Loading text="Loading shifts and tasks..." />
      </div>
    );
  }

  const onNow = (s: Shift) => {
    const start = new Date(s.start);
    const end = new Date(s.end);
    return s.status === "scheduled" && now >= start && now <= end;
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-stone-900 sm:text-3xl">
            <ClipboardList className="h-7 w-7" aria-hidden /> Staff hub
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Shifts for the next 7 days, open tasks, and completion.
          </p>
        </div>
        <Button variant="secondary" onClick={load}>
          <RefreshCw className="h-4 w-4" aria-hidden /> Refresh
        </Button>
      </header>

      {error ? (
        <div className="mb-4">
          <ErrorNote message={error} onRetry={load} />
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="shifts-heading">
          <SectionTitle
            title="Shifts"
            subtitle="Today plus the next 7 days"
            right={<CalendarDays className="h-4 w-4 text-stone-400" aria-hidden />}
          />
          {shiftsByDay.length === 0 ? (
            <EmptyState title="No shifts scheduled in this window." />
          ) : (
            <div className="space-y-5">
              {shiftsByDay.map(([day, dayShifts]) => (
                <div key={day}>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-stone-400">
                    {day}
                  </h3>
                  <ul className="space-y-2">
                    {dayShifts.map((s) => (
                      <li
                        key={s.id}
                        className={cn(
                          "flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border bg-white p-3.5",
                          onNow(s) ? "border-emerald-300 bg-emerald-50/50" : "border-stone-200",
                        )}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-stone-900">
                            {s.staff.name}
                            <span className="ml-2 rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-stone-500">
                              {s.staff.role}
                            </span>
                          </p>
                          <p className="mt-0.5 text-xs text-stone-500">
                            {timeLabel(s.start)} – {timeLabel(s.end)}
                            {s.zone ? ` · ${s.zone}` : ""}
                          </p>
                        </div>
                        {onNow(s) ? (
                          <Badge status="in_progress" />
                        ) : (
                          <Badge status={s.status === "completed" ? "done" : "open"} />
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>

        <section aria-labelledby="tasks-heading">
          <SectionTitle
            title="Tasks"
            subtitle="Manual and system-generated (auto restock)"
            right={<Cog className="h-4 w-4 text-stone-400" aria-hidden />}
          />
          <div className="mb-3 inline-flex rounded-lg border border-stone-200 bg-white p-1">
            {(["open", "done"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setTaskFilter(f)}
                className={cn(
                  "min-h-[36px] rounded-md px-4 py-1.5 text-sm font-medium transition-colors",
                  taskFilter === f
                    ? "bg-stone-900 text-white"
                    : "text-stone-600 hover:bg-stone-100",
                )}
              >
                {f === "open" ? "Open" : "Completed"}
              </button>
            ))}
          </div>

          {visibleTasks.length === 0 ? (
            <EmptyState
              title={taskFilter === "open" ? "No open tasks. Nice." : "Nothing completed yet."}
            />
          ) : (
            <ul className="max-h-[560px] space-y-3 overflow-y-auto pr-1 scroll-thin">
              {visibleTasks.map((t) => (
                <li key={t.id} className="rounded-xl border border-stone-200 bg-white p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1 text-sm font-semibold text-stone-900">
                      {t.title}
                    </span>
                    <PriorityBadge priority={t.priority} />
                    <Badge status={t.status} />
                    {t.source === "system" ? (
                      <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-stone-500 ring-1 ring-inset ring-stone-200">
                        Auto
                      </span>
                    ) : null}
                  </div>
                  {t.description ? (
                    <p className="mt-1.5 text-sm leading-snug text-stone-600">
                      {t.description}
                    </p>
                  ) : null}
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500">
                    <span>
                      {t.assignee
                        ? `${t.assignee.name} (${t.assignee.role})`
                        : "Unassigned"}
                    </span>
                    <span>· {timeAgo(t.createdAt)}</span>
                    {t.completedAt ? (
                      <span>
                        · completed {timeAgo(t.completedAt)}
                      </span>
                    ) : null}
                    {t.inventoryItem ? (
                      <span>
                        · linked to {t.inventoryItem.name} ({t.inventoryItem.unit})
                      </span>
                    ) : null}
                  </div>
                  {t.status !== "done" ? (
                    <div className="mt-3 flex gap-2">
                      {t.status === "open" ? (
                        <Button
                          variant="secondary"
                          className="px-3 py-1.5"
                          disabled={busyId === t.id}
                          onClick={() => updateTask(t, "in_progress")}
                        >
                          Start
                        </Button>
                      ) : null}
                      <Button
                        className="px-3 py-1.5"
                        disabled={busyId === t.id}
                        onClick={() => updateTask(t, "done")}
                      >
                        Mark done
                      </Button>
                    </div>
                  ) : (
                    <div className="mt-3">
                      <Button
                        variant="secondary"
                        className="px-3 py-1.5"
                        disabled={busyId === t.id}
                        onClick={() => updateTask(t, "open")}
                      >
                        Reopen
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-stone-400">
            Status values: {humanLabel("open")}, {humanLabel("in_progress")},{" "}
            {humanLabel("done")}.
          </p>
        </section>
      </div>
    </div>
  );
}
