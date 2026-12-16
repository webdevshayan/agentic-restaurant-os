"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import { Loader2, Play, RefreshCw, Sparkles, CheckCircle2, Settings2 } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorNote,
  Loading,
  SectionTitle,
} from "@/components/ui";
import { timeAgo, dateTimeLabel } from "@/lib/format";
import { cn } from "@/lib/status";
import { AiBrief, AiSettings } from "@/components/ai-assist";

interface AgentDef {
  id: string;
  name: string;
  tagline: string;
  description: string;
  computes: string[];
}

interface RunRow {
  id: string;
  agent: string;
  input: string;
  summary: string;
  createdAt: string;
}

interface RunResult {
  runId: string;
  agent: string;
  summary: string;
  data: Record<string, unknown>;
}

export default function AgentsPage() {
  const [agents, setAgents] = useState<AgentDef[]>([]);
  const [runs, setRuns] = useState<RunRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [running, setRunning] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, RunResult>>({});
  const [expandedRun, setExpandedRun] = useState<string | null>(null);
  const [expandedResult, setExpandedResult] = useState<string | null>(null);
  const [aiSettingsOpen, setAiSettingsOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const [agentsRes, runsRes] = await Promise.all([
        fetch("/api/agents"),
        fetch("/api/agent/runs?limit=50"),
      ]);
      if (!agentsRes.ok || !runsRes.ok) throw new Error("Could not load agents.");
      const agentsData = (await agentsRes.json()) as { agents: AgentDef[] };
      const runsData = (await runsRes.json()) as { runs: RunRow[] };
      setAgents(agentsData.agents);
      setRuns(runsData.runs);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load agents.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function trigger(agentId: string) {
    setRunning(agentId);
    try {
      const res = await fetch("/api/agent/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agent: agentId }),
      });
      const data = (await res.json()) as RunResult & { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Agent run failed.");
      setResults((prev) => ({ ...prev, [agentId]: data }));
      setExpandedResult(agentId);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Agent run failed.");
    } finally {
      setRunning(null);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10">
        <Loading text="Loading the agent roster..." />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-stone-900 sm:text-3xl">
            <Sparkles className="h-7 w-7" aria-hidden /> Agents
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-stone-600">
            Five deterministic agents over live database state — every run is
            logged to the AgentRun table. Optional AI briefs on top: bring your
            own OpenRouter key (free models only) and the model narrates the
            real run output, never invented numbers.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => setAiSettingsOpen(true)}>
            <Settings2 className="h-4 w-4" aria-hidden /> AI Settings
          </Button>
          <Button variant="secondary" onClick={load}>
            <RefreshCw className="h-4 w-4" aria-hidden /> Refresh log
          </Button>
        </div>
      </header>

      <AiSettings open={aiSettingsOpen} onClose={() => setAiSettingsOpen(false)} />

      {error ? (
        <div className="mb-4">
          <ErrorNote message={error} onRetry={load} />
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {agents.map((agent) => {
          const result = results[agent.id];
          const busy = running === agent.id;
          return (
            <Card key={agent.id} className="flex h-full flex-col">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-semibold text-stone-900">{agent.name}</h2>
                  <p className="mt-0.5 text-xs font-medium uppercase tracking-wide text-stone-400">
                    {agent.tagline}
                  </p>
                </div>
                <span className="rounded-full bg-stone-100 px-2 py-0.5 font-mono text-[10px] text-stone-500">
                  {agent.id}
                </span>
              </div>
              <p className="mt-2.5 text-sm leading-relaxed text-stone-600">
                {agent.description}
              </p>
              <ul className="mt-3 space-y-1.5">
                {agent.computes.map((c) => (
                  <li key={c} className="flex items-start gap-2 text-xs text-stone-500">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden />
                    {c}
                  </li>
                ))}
              </ul>

              <div className="mt-auto pt-4">
                {result ? (
                  <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                      Latest result
                    </p>
                    <p className="mt-1 text-sm text-emerald-900">{result.summary}</p>
                    <button
                      type="button"
                      className="mt-2 text-xs font-medium text-emerald-800 underline hover:text-emerald-950"
                      onClick={() =>
                        setExpandedResult((prev) =>
                          prev === agent.id ? null : agent.id,
                        )
                      }
                    >
                      {expandedResult === agent.id ? "Hide details" : "View details"}
                    </button>
                    {expandedResult === agent.id ? (
                      <pre className="mt-2 max-h-56 overflow-auto rounded-md bg-white/70 p-2 font-mono text-[10px] leading-relaxed text-stone-700 scroll-thin">
                        {JSON.stringify(result.data, null, 2)}
                      </pre>
                    ) : null}
                  </div>
                ) : null}
                <Button className="w-full" disabled={busy} onClick={() => trigger(agent.id)}>
                  {busy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Running...
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4" aria-hidden /> Run agent
                    </>
                  )}
                </Button>
                <AiBrief agentId={agent.id} />
              </div>
            </Card>
          );
        })}
      </div>

      <section className="mt-10" aria-labelledby="run-log">
        <SectionTitle
          title="Run log"
          subtitle="Every trigger is persisted (agent, input, output JSON, timestamp)"
        />
        {runs.length === 0 ? (
          <EmptyState
            title="No runs logged yet."
            hint="Trigger any agent above — the run will appear here."
          />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-hidden rounded-xl border border-stone-200 bg-white sm:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-stone-200 bg-stone-50 text-left text-xs uppercase tracking-wider text-stone-500">
                    <th className="px-4 py-3 font-medium">When</th>
                    <th className="px-4 py-3 font-medium">Agent</th>
                    <th className="px-4 py-3 font-medium">Summary</th>
                    <th className="px-4 py-3 text-right font-medium">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {runs.map((run) => (
                    <Fragment key={run.id}>
                      <tr className="align-top">
                        <td className="whitespace-nowrap px-4 py-3 text-stone-500">
                          {dateTimeLabel(run.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          <Badge status="in_progress" className="font-mono text-[11px]">
                            {run.agent}
                          </Badge>
                        </td>
                        <td className="max-w-md px-4 py-3 text-stone-700">
                          {run.summary || "(no summary)"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <button
                            type="button"
                            className="text-xs font-medium text-stone-600 underline hover:text-stone-900"
                            onClick={() =>
                              setExpandedRun((prev) => (prev === run.id ? null : run.id))
                            }
                          >
                            {expandedRun === run.id ? "Hide" : "Inspect"}
                          </button>
                        </td>
                      </tr>
                      {expandedRun === run.id ? (
                        <tr>
                          <td colSpan={4} className="bg-stone-50 px-4 py-3">
                            <p className="mb-1 text-xs font-medium text-stone-500">
                              Input
                            </p>
                            <pre className="mb-3 max-h-32 overflow-auto rounded-md bg-white p-2 font-mono text-[10px] scroll-thin">
                              {run.input}
                            </pre>
                            <p className="mb-1 text-xs font-medium text-stone-500">
                              Summary
                            </p>
                            <p className="text-xs text-stone-600">
                              {run.summary || "-"}
                            </p>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <ul className="space-y-3 sm:hidden">
              {runs.map((run) => (
                <li key={run.id} className="rounded-xl border border-stone-200 bg-white p-4">
                  <div className="flex items-center justify-between gap-2">
                    <Badge status="in_progress" className="font-mono text-[11px]">
                      {run.agent}
                    </Badge>
                    <span className="text-xs text-stone-400">{timeAgo(run.createdAt)}</span>
                  </div>
                  <p className="mt-2 text-sm text-stone-700">{run.summary || "(no summary)"}</p>
                  <p className="mt-1 text-xs text-stone-400">
                    {dateTimeLabel(run.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
