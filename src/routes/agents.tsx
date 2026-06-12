import React, { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bot, CheckCircle2, XCircle, Clock, Loader2, RefreshCw, ToggleLeft, ToggleRight, DollarSign } from "lucide-react";
import { getAutonomousMode, setAutonomousMode } from "@/lib/selection.functions";

export const Route = createFileRoute("/agents")({
  component: AgentsPage,
});

type AgentRun = {
  id:          string;
  workflow:    string;
  step:        string;
  status:      "pending" | "running" | "success" | "failed";
  parentRunId: string | null;
  input:       unknown;
  output:      unknown;
  model:       string | null;
  latencyMs:   number | null;
  costUsd:     string | null;
  error:       string | null;
  createdAt:   string;
};

const STATUS_ICON: Record<AgentRun["status"], React.ReactNode> = {
  pending: <Clock    className="size-3 text-muted-foreground" />,
  running: <Loader2  className="size-3 text-accent animate-spin" />,
  success: <CheckCircle2 className="size-3 text-primary" />,
  failed:  <XCircle  className="size-3 text-destructive" />,
};

const STATUS_COLOR: Record<AgentRun["status"], string> = {
  pending: "text-muted-foreground",
  running: "text-accent",
  success: "text-primary",
  failed:  "text-destructive",
};

function fmt(ms: number | null) {
  if (ms == null) return "—";
  return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`;
}

function fmtCost(cost: string | null) {
  if (!cost) return "—";
  const n = parseFloat(cost);
  return n < 0.001 ? `<$0.001` : `$${n.toFixed(4)}`;
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    month: "short", day: "numeric",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  });
}

const WORKFLOWS = ["all", "content-generation", "debate", "embed", "cluster", "analyze"];

export default function AgentsPage() {
  const qc              = useQueryClient();
  const fetchAuto       = useServerFn(getAutonomousMode);
  const updateAuto      = useServerFn(setAutonomousMode);
  const [workflow, setWorkflow] = useState("all");
  const [expanded, setExpanded] = useState<string | null>(null);

  const { data: autonomousMode = false } = useQuery({
    queryKey: ["autonomous-mode"],
    queryFn:  () => fetchAuto(),
    staleTime: 60_000,
  });

  const autoMut = useMutation({
    mutationFn: (enabled: boolean) => updateAuto({ data: { enabled } }),
    onSuccess:  () => qc.invalidateQueries({ queryKey: ["autonomous-mode"] }),
  });

  const { data: runs = [], isFetching, refetch } = useQuery<AgentRun[]>({
    queryKey: ["agent-runs", workflow],
    queryFn: async () => {
      const wf  = workflow === "all" ? "" : workflow;
      const res = await fetch(`/api/internal/agent-runs?workflow=${wf}&limit=100`);
      if (!res.ok) throw new Error("Failed to load agent runs");
      return res.json();
    },
    refetchInterval: 8000,
  });

  const parents    = runs.filter((r) => !r.parentRunId);
  const childrenOf = (id: string) => runs.filter((r) => r.parentRunId === id);

  // Cost breakdown by model + workflow
  const costBreakdown = useMemo(() => {
    const map: Record<string, { runs: number; cost: number }> = {};
    for (const r of runs) {
      if (!r.costUsd) continue;
      const key = `${r.workflow} / ${r.model ?? "unknown"}`;
      if (!map[key]) map[key] = { runs: 0, cost: 0 };
      map[key].runs++;
      map[key].cost += parseFloat(r.costUsd);
    }
    return Object.entries(map)
      .sort((a, b) => b[1].cost - a[1].cost)
      .slice(0, 8);
  }, [runs]);

  const totalCost = runs.reduce((s, r) => s + (r.costUsd ? parseFloat(r.costUsd) : 0), 0);

  return (
    <div className="p-6 space-y-6 font-mono max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-3">
          <Bot className="size-5 text-primary" />
          <h1 className="text-xl font-display tracking-tight">AGENT_RUNS</h1>
          {isFetching && <Loader2 className="size-3 text-muted-foreground animate-spin" />}
        </div>
        <div className="flex items-center gap-3">
          {/* Autonomous mode toggle */}
          <button
            onClick={() => autoMut.mutate(!autonomousMode)}
            disabled={autoMut.isPending}
            className={`flex items-center gap-2 px-3 py-1.5 border text-xs transition ${
              autonomousMode
                ? "border-accent text-accent bg-accent/10"
                : "border-border text-muted-foreground hover:border-foreground"
            }`}
          >
            {autonomousMode
              ? <ToggleRight className="size-4" />
              : <ToggleLeft  className="size-4" />}
            AUTONOMOUS {autonomousMode ? "ON" : "OFF"}
          </button>
          <button
            onClick={() => refetch()}
            className="flex items-center gap-2 px-3 py-1.5 border border-border hover:border-primary hover:text-primary text-muted-foreground text-xs transition"
          >
            <RefreshCw className="size-3" /> REFRESH
          </button>
        </div>
      </div>

      {/* Workflow filter */}
      <div className="flex gap-2 flex-wrap text-xs">
        {WORKFLOWS.map((wf) => (
          <button
            key={wf}
            onClick={() => setWorkflow(wf)}
            className={`px-3 py-1 border transition ${
              workflow === wf
                ? "border-primary text-primary bg-primary/10"
                : "border-border text-muted-foreground hover:border-foreground hover:text-foreground"
            }`}
          >
            {wf.toUpperCase()}
          </button>
        ))}
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
        {(["success", "running", "failed", "pending"] as const).map((s) => {
          const c = runs.filter((r) => r.status === s && !r.parentRunId).length;
          return (
            <div key={s} className="border border-border p-3 space-y-1">
              <div className="text-muted-foreground tracking-widest">{s.toUpperCase()}</div>
              <div className={`text-2xl font-display ${STATUS_COLOR[s]}`}>{c}</div>
            </div>
          );
        })}
      </div>

      {/* Cost breakdown */}
      {costBreakdown.length > 0 && (
        <div className="border border-border">
          <div className="px-4 py-2 border-b border-border flex items-center gap-2 text-xs">
            <DollarSign className="size-3 text-accent" />
            <span className="text-muted-foreground tracking-widest">COST_BREAKDOWN</span>
            <span className="ml-auto text-accent">${totalCost.toFixed(4)} total</span>
          </div>
          <div className="divide-y divide-border/50">
            {costBreakdown.map(([key, v]) => (
              <div key={key} className="flex items-center gap-4 px-4 py-2 text-xs">
                <span className="flex-1 text-foreground/80 truncate">{key}</span>
                <span className="text-muted-foreground">{v.runs} runs</span>
                <span className="text-accent w-20 text-right">${v.cost.toFixed(4)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Runs table */}
      {parents.length === 0 ? (
        <div className="border border-border p-8 text-center text-muted-foreground text-sm">
          No agent runs recorded yet.
        </div>
      ) : (
        <div className="space-y-2">
          {parents.map((run) => {
            const isOpen   = expanded === run.id;
            const children = childrenOf(run.id);
            return (
              <div key={run.id} className="border border-border">
                {/* Parent row */}
                <button
                  className="w-full flex items-center gap-3 px-4 py-3 text-xs text-left hover:bg-secondary/30 transition"
                  onClick={() => setExpanded(isOpen ? null : run.id)}
                >
                  <span className="flex-shrink-0">{STATUS_ICON[run.status]}</span>
                  <span className={`w-20 ${STATUS_COLOR[run.status]}`}>{run.status.toUpperCase()}</span>
                  <span className="text-primary w-28 truncate">{run.workflow}</span>
                  <span className="text-muted-foreground w-24 truncate">{run.step}</span>
                  <span className="text-foreground flex-1 truncate hidden sm:block">{run.model ?? "—"}</span>
                  <span className="text-muted-foreground w-16 text-right">{fmt(run.latencyMs)}</span>
                  <span className="text-accent w-16 text-right">{fmtCost(run.costUsd)}</span>
                  <span className="text-muted-foreground hidden lg:block">{fmtDate(run.createdAt)}</span>
                  {children.length > 0 && (
                    <span className="text-xs text-muted-foreground ml-2">
                      {isOpen ? "▲" : `▼ ${children.length}`}
                    </span>
                  )}
                </button>

                {/* Error */}
                {run.error && (
                  <div className="px-4 py-2 text-xs text-destructive bg-destructive/5 border-t border-border">
                    ERR: {run.error}
                  </div>
                )}

                {/* Debate transcript / children */}
                {isOpen && children.length > 0 && (
                  <div className="border-t border-border bg-background/30">
                    {run.workflow === "debate" && (
                      <div className="px-4 py-2 text-[10px] text-muted-foreground border-b border-border/50 tracking-widest">
                        // DEBATE_TRANSCRIPT
                      </div>
                    )}
                    <div className="divide-y divide-border/50">
                      {children.map((child) => {
                        const out = typeof child.output === "object" && child.output !== null
                          ? JSON.stringify(child.output)
                          : String(child.output ?? "");
                        return (
                          <div key={child.id} className="px-8 py-3 text-xs space-y-1">
                            <div className="flex items-center gap-3 text-muted-foreground">
                              <span>{STATUS_ICON[child.status]}</span>
                              <span className={`w-20 ${STATUS_COLOR[child.status]}`}>{child.status}</span>
                              <span className="text-foreground/80 font-medium">{child.step}</span>
                              <span className="ml-auto">{fmt(child.latencyMs)}</span>
                              {child.costUsd && <span className="text-accent">{fmtCost(child.costUsd)}</span>}
                            </div>
                            {out && (
                              <div className="text-muted-foreground leading-relaxed pl-6 max-h-32 overflow-y-auto whitespace-pre-wrap">
                                {out.slice(0, 400)}{out.length > 400 && "…"}
                              </div>
                            )}
                            {child.error && (
                              <div className="pl-6 text-destructive">{child.error}</div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
