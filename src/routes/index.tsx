import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Panel } from "@/components/ui/panel";
import { ScoreBadge } from "@/components/ui/score-badge";
import { systemStats } from "@/lib/mock-data";
import { getDashboard, getPipelineStatus, getWeeklyCost, getVelocityData } from "@/lib/dashboard.functions";
import { getWeeklySelectionStatus, runWeeklySelection } from "@/lib/selection.functions";
import { runIngestion } from "@/lib/ingest.functions";
import { scoreSignals } from "@/lib/score.functions";
import {
  ArrowUpRight, FileText, Radio, Sparkles, ChevronRight,
  Loader2, Play, CheckCircle2, XCircle, CalendarCheck, TrendingUp,
} from "lucide-react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "Command Center — LifeOS Archive" }] }),
  component: Dashboard,
});

function Stat({ label, value, delta }: { label: string; value: string | number; delta?: string }) {
  return (
    <div className="border border-border p-3 bg-card/40">
      <div className="font-mono text-[10px] text-muted-foreground tracking-widest">{label}</div>
      <div className="font-mono text-2xl mt-1 text-foreground">{value}</div>
      {delta && <div className="font-mono text-[10px] text-accent text-glow-acid mt-1">{delta}</div>}
    </div>
  );
}

function ServiceDot({ ok, label }: { ok: boolean; label: string }) {
  return (
    <div className="flex items-center gap-1.5 font-mono text-[10px]">
      {ok
        ? <CheckCircle2 className="size-3 text-primary" />
        : <XCircle      className="size-3 text-destructive" />}
      <span className={ok ? "text-foreground" : "text-destructive"}>{label}</span>
    </div>
  );
}

function Dashboard() {
  const fetchDash    = useServerFn(getDashboard);
  const fetchStatus  = useServerFn(getPipelineStatus);
  const fetchCost    = useServerFn(getWeeklyCost);
  const fetchVel     = useServerFn(getVelocityData);
  const fetchSel     = useServerFn(getWeeklySelectionStatus);
  const sweep        = useServerFn(runIngestion);
  const score        = useServerFn(scoreSignals);
  const runSel       = useServerFn(runWeeklySelection);
  const qc           = useQueryClient();
  const [log, setLog] = useState<string[]>([]);

  const { data, isLoading } = useQuery({
    queryKey: ["dashboard"],
    queryFn:  () => fetchDash(),
    refetchOnWindowFocus: false,
  });

  const { data: pipelineStatus } = useQuery({
    queryKey: ["pipeline-status"],
    queryFn:  () => fetchStatus(),
    refetchInterval: 30_000,
  });

  const { data: weekCost } = useQuery({
    queryKey: ["weekly-cost"],
    queryFn:  () => fetchCost(),
    refetchInterval: 60_000,
  });

  const { data: velocityData = [] } = useQuery({
    queryKey: ["velocity"],
    queryFn:  () => fetchVel(),
    staleTime: 300_000,
  });

  const { data: selStatus } = useQuery({
    queryKey: ["weekly-selection-status"],
    queryFn:  () => fetchSel(),
    refetchInterval: 60_000,
  });

  const append = (line: string) =>
    setLog((l) => [`${new Date().toISOString().slice(11, 19)} ${line}`, ...l].slice(0, 20));

  const sweepMut = useMutation({
    mutationFn: async () => {
      append("[SYS] ingestion sweep initiated…");
      const res = await sweep({ data: {} });
      append(`[OK] sweep complete · seen=${res.totals.seen} new=${res.totals.fresh} failed=${res.totals.failed}`);
      append("[SYS] scoring next 10 signals…");
      const sc = await score({ data: { limit: 10 } });
      append(`[OK] scored=${sc.scored ?? 0}`);
      return res;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["dashboard"] }),
    onError: (e: any) => append(`[ERR] ${e?.message ?? e}`),
  });

  const selMut = useMutation({
    mutationFn: () => runSel({ data: { force: false } }),
    onSuccess: (r) => {
      append(`[OK] selection · ${r.selected} signals · status=${r.status}`);
      qc.invalidateQueries({ queryKey: ["weekly-selection-status"] });
    },
    onError: (e: any) => append(`[ERR] ${e?.message ?? e}`),
  });

  const top      = data?.topSignals ?? [];
  const activity = data?.activitySignals ?? [];

  return (
    <div className="relative">
      <div className="grid-bg absolute inset-0 opacity-40 pointer-events-none" />
      <div className="relative p-4 md:p-6 space-y-4">
        {/* Header */}
        <div className="flex items-end justify-between flex-wrap gap-4">
          <div>
            <div className="font-mono text-xs text-primary text-glow-cyan tracking-widest">// COMMAND_CENTER</div>
            <h1 className="font-display text-4xl md:text-5xl mt-1 cursor-blink">Signal intelligence, live</h1>
            <p className="font-mono text-sm text-muted-foreground mt-2">
              &gt; {data?.sources?.filter((s: any) => s.enabled).length ?? 0} active sources · last sweep{" "}
              {data?.lastRun?.startedAt ? new Date(data.lastRun.startedAt).toLocaleString() : "—"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => sweepMut.mutate()}
              disabled={sweepMut.isPending}
              className="flex items-center gap-2 border border-primary text-primary px-4 py-2 text-xs font-mono hover:bg-primary hover:text-primary-foreground transition glow-cyan disabled:opacity-50"
            >
              {sweepMut.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Play className="size-3.5" />}
              {sweepMut.isPending ? "RUNNING…" : "RUN_SWEEP"}
            </button>
          </div>
        </div>

        {/* Pipeline status bar */}
        <div className="border border-border bg-card/40 px-4 py-2 flex flex-wrap items-center gap-x-6 gap-y-2">
          <span className="font-mono text-[10px] text-muted-foreground tracking-widest">SERVICES:</span>
          <ServiceDot ok={!!pipelineStatus?.worker}  label="synthesis-worker" />
          <ServiceDot ok={!!pipelineStatus?.qdrant}  label="qdrant" />
          <ServiceDot ok={!!pipelineStatus?.meili}   label="meilisearch" />
          <ServiceDot ok={!!pipelineStatus?.temporal} label="temporal" />
        </div>

        {/* Stats row */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <Stat label="SIGNALS_INGESTED"  value={(data?.totalSignals ?? 0).toLocaleString()} delta={data?.lastRun ? `+${data.lastRun.itemsNew ?? 0} last sweep` : undefined} />
          <Stat label="HIGH_SIGNALS"      value={data?.highSignalCount ?? 0} delta="score ≥ 80" />
          <Stat label="PENDING_APPROVAL"  value={(data as any)?.pendingApprovals ?? 0} delta="ready to publish" />
          <Stat label="WEEKLY_COST"       value={weekCost ? `$${weekCost.costUsd.toFixed(2)}` : "—"} delta="this week" />
          <Stat label="SOURCES"           value={data?.sources?.length ?? 0} delta={`${data?.sources?.filter((s: any) => s.enabled).length ?? 0} enabled`} />
        </div>

        {/* Weekly selection status */}
        <div className="border border-border bg-card/40 px-4 py-3 flex flex-wrap items-center gap-4">
          <CalendarCheck className="size-4 text-primary" />
          <div className="flex-1 font-mono text-xs">
            <span className="text-muted-foreground">WEEKLY_SET</span>
            {selStatus?.total
              ? (
                <span className="ml-3 text-foreground">
                  {selStatus.total} signals · newsletter={selStatus.newsletter} · posts={selStatus.posts} · research={selStatus.research}
                  <span className="ml-2 text-accent">{selStatus.weekIso}</span>
                </span>
              )
              : <span className="ml-3 text-muted-foreground">not yet selected for {selStatus?.weekIso ?? "this week"}</span>
            }
          </div>
          <button
            onClick={() => selMut.mutate()}
            disabled={selMut.isPending}
            className="flex items-center gap-1.5 px-3 py-1.5 border border-primary text-primary font-mono text-[10px] hover:bg-primary hover:text-primary-foreground transition disabled:opacity-50"
          >
            {selMut.isPending ? <Loader2 className="size-3 animate-spin" /> : <CalendarCheck className="size-3" />}
            {selMut.isPending ? "SELECTING…" : "RUN_SELECTION"}
          </button>
        </div>

        {/* Main content grid */}
        <div className="grid lg:grid-cols-3 gap-4">
          <Panel className="lg:col-span-2" title="TOP_SIGNALS // LATEST" meta={`${top.length} ACTIVE`}>
            {isLoading && <div className="p-6 font-mono text-xs text-muted-foreground cursor-blink">[SYS] querying signals…</div>}
            {!isLoading && top.length === 0 && (
              <div className="p-8 font-mono text-sm text-muted-foreground">
                <div className="text-primary">$ select * from signals order by score desc</div>
                <div className="mt-2">&gt; No scored signals yet. Click <span className="text-accent">RUN_SWEEP</span> to ingest + score.</div>
              </div>
            )}
            <div className="divide-y divide-border">
              {top.map((s: any, i: number) => (
                <Link key={s.id} to="/signals" className="flex items-start gap-4 p-3 hover:bg-secondary/40 transition group">
                  <div className="font-mono text-xs text-muted-foreground mt-1 w-10">{(i + 1).toString().padStart(2, "0")}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 font-mono text-[10px] text-muted-foreground">
                      <span className="text-primary">{s.id.slice(0, 8)}</span>
                      <span>·</span><span>{s.source}</span>
                      <span>·</span><span>{s.category}</span>
                    </div>
                    <div className="mt-1 text-sm text-foreground group-hover:text-primary transition truncate">{s.title}</div>
                    {s.summary && <div className="mt-1 text-xs text-muted-foreground line-clamp-1">{s.summary}</div>}
                  </div>
                  <ScoreBadge score={s.score} />
                  <ArrowUpRight className="size-4 text-muted-foreground group-hover:text-primary transition" />
                </Link>
              ))}
            </div>
          </Panel>

          <div className="space-y-4">
            <Panel title="OPS_LOG" meta="STREAM">
              <div className="font-mono text-[11px] p-3 max-h-48 overflow-y-auto">
                {log.length === 0 && <div className="text-muted-foreground cursor-blink">&gt; idle. awaiting operator command.</div>}
                {log.map((l, i) => (
                  <div key={i} className="text-foreground/80 leading-relaxed">
                    <span className="text-muted-foreground">{l.slice(0, 8)}</span>{" "}
                    <span>{l.slice(9)}</span>
                  </div>
                ))}
              </div>
            </Panel>

            <Panel title="QUICK_ACTIONS">
              <div className="grid grid-cols-2 gap-px bg-border">
                {[
                  { label: "Signals", icon: Radio,         to: "/signals" },
                  { label: "Draft",   icon: FileText,       to: "/content" },
                  { label: "Trends",  icon: Sparkles,       to: "/trends" },
                  { label: "Archive", icon: ChevronRight,   to: "/archive" },
                ].map((a) => (
                  <Link key={a.label} to={a.to} className="flex items-center gap-2 p-3 bg-card hover:bg-secondary text-sm transition">
                    <a.icon className="size-4 text-primary" /> {a.label}
                  </Link>
                ))}
              </div>
            </Panel>
          </div>
        </div>

        {/* Signal velocity chart */}
        {velocityData.length > 0 && (
          <Panel title="SIGNAL_VELOCITY // MONTHLY" meta="LAST 12 MONTHS">
            <div className="p-3 h-40">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={velocityData} margin={{ top: 4, right: 8, left: 0, bottom: 4 }}>
                  <XAxis
                    dataKey="period"
                    tick={{ fontFamily: "monospace", fontSize: 10, fill: "var(--muted-foreground)" }}
                    tickFormatter={(v: string) => v.slice(5)}
                    axisLine={false} tickLine={false}
                  />
                  <YAxis
                    tick={{ fontFamily: "monospace", fontSize: 10, fill: "var(--muted-foreground)" }}
                    axisLine={false} tickLine={false} width={35}
                  />
                  <Tooltip
                    contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", fontFamily: "monospace", fontSize: 11 }}
                    labelStyle={{ color: "var(--primary)" }}
                    itemStyle={{ color: "var(--foreground)" }}
                  />
                  <Line type="monotone" dataKey="count" stroke="var(--primary)" strokeWidth={1.5} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        )}

        {/* Activity feed */}
        <Panel title="ACTIVITY_FEED // STREAM" meta={`${activity.length} ITEMS`}>
          <div className="relative">
            <div className="scan-line" />
            <div className="font-mono text-xs">
              {activity.length === 0 && (
                <div className="px-3 py-6 text-muted-foreground">&gt; No activity. Run sweep to populate.</div>
              )}
              {activity.map((s: any) => (
                <div key={s.id} className="flex items-center gap-3 px-3 py-1.5 border-b border-border/40 hover:bg-secondary/30">
                  <span className="text-muted-foreground">{s.date}</span>
                  <span className="text-primary">[{(s.source || "src").toUpperCase()}]</span>
                  <span className="text-accent">›</span>
                  <span className="text-foreground truncate flex-1">{s.title}</span>
                  <span className="text-muted-foreground">score={s.score}</span>
                </div>
              ))}
            </div>
          </div>
        </Panel>

        <div className="text-[10px] font-mono text-muted-foreground/70 text-right">
          v2.4.1 · uptime {systemStats.uptime}
        </div>
      </div>
    </div>
  );
}
