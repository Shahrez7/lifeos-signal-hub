import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { clsx } from "clsx";
import { Panel } from "@/components/ui/panel";
import { getClusters, getEntityTrendsRanking } from "@/lib/dashboard.functions";
import { TrendingUp, TrendingDown, Minus, Loader2 } from "lucide-react";

export const Route = createFileRoute("/trends")({
  validateSearch: (search: Record<string, unknown>) => ({
    tab: typeof search.tab === "string" ? search.tab : undefined,
    cluster: typeof search.cluster === "string" ? search.cluster : undefined,
  }),
  head: () => ({ meta: [{ title: "Trends — LifeOS Archive" }] }),
  component: TrendsPage,
});

const POSITIONS = [
  { x: 28, y: 35 }, { x: 62, y: 28 }, { x: 80, y: 55 },
  { x: 45, y: 62 }, { x: 18, y: 70 }, { x: 70, y: 78 },
  { x: 38, y: 18 }, { x: 55, y: 45 }, { x: 25, y: 50 },
  { x: 72, y: 40 }, { x: 50, y: 80 }, { x: 85, y: 25 },
  { x: 10, y: 30 }, { x: 60, y: 65 }, { x: 35, y: 85 },
];

function tabClass(active: boolean) {
  return clsx(
    "font-mono text-xs px-3 py-1.5 border transition",
    active
      ? "border-primary text-primary text-glow-cyan bg-primary/10"
      : "border-border text-muted-foreground hover:border-primary/40",
  );
}

function TrendsPage() {
  const { tab, cluster: highlightClusterId } = Route.useSearch();
  const themeTab = tab !== "entities";

  const fetchClusters = useServerFn(getClusters);
  const fetchEntities = useServerFn(getEntityTrendsRanking);

  const { data: clusters = [], isLoading: clustersLoading } = useQuery({
    queryKey: ["clusters"],
    queryFn: () => fetchClusters(),
    refetchOnWindowFocus: false,
    enabled: themeTab,
  });

  const { data: entities = [], isLoading: entitiesLoading } = useQuery({
    queryKey: ["entity-trends-ranking"],
    queryFn: () => fetchEntities(),
    refetchOnWindowFocus: false,
    enabled: !themeTab,
  });

  const isLoading = themeTab ? clustersLoading : entitiesLoading;
  const max = clusters.length > 0 ? Math.max(...clusters.map((t) => t.signalCount), 1) : 1;

  if (isLoading) {
    return (
      <div className="p-4 md:p-6 flex items-center gap-3 font-mono text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        [SYS] loading trend analysis…
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div>
        <div className="font-mono text-xs text-primary text-glow-cyan tracking-widest">// TREND_ANALYSIS</div>
        <h1 className="font-display text-4xl mt-1 text-foreground">AI trends</h1>
        <p className="font-mono text-sm text-muted-foreground mt-1">
          &gt; Themes from semantic clustering · Market entities assigned from signals
        </p>
        <nav className="flex gap-2 mt-4 flex-wrap">
          <Link to="/trends" search={{ tab: "themes" }} className={tabClass(themeTab)}>
            Theme clusters
          </Link>
          <Link to="/trends" search={{ tab: "entities" }} className={tabClass(tab === "entities")}>
            Companies &amp; products
          </Link>
        </nav>
      </div>

      {themeTab && clusters.length === 0 && (
        <Panel>
          <div className="p-12 font-mono text-sm text-center text-muted-foreground space-y-3">
            <div className="text-primary text-lg">$ select * from clusters</div>
            <div>&gt; No clusters yet.</div>
            <div className="text-xs">
              Run ingestion + embedding, then trigger <span className="text-accent">POST /api/internal/synthesize</span> with{" "}
              <span className="text-accent">action: &quot;cluster&quot;</span> once you have ≥ 100 embedded signals.
            </div>
          </div>
        </Panel>
      )}

      {themeTab && clusters.length > 0 && (
        <>
          <div>
            <div className="font-mono text-xs text-muted-foreground tracking-wider mb-1">CLUSTER_CONTEXT</div>
            <p className="font-mono text-sm text-muted-foreground">
              &gt; {clusters[0]?.weekIso ?? "—"} · {clusters.length} clusters (this/prev month counts + MACD-style momentum)
            </p>
          </div>

          <div className="grid lg:grid-cols-3 gap-4">
            <Panel className="lg:col-span-2" title="CLUSTER_MAP // SIGNAL_VOLUME × MOMENTUM" meta="LIVE">
              <div className="relative grid-bg h-[500px] overflow-hidden">
                <div className="scan-line" />
                {clusters.slice(0, POSITIONS.length).map((t, i) => {
                  const size = 60 + (t.signalCount / max) * 100;
                  const pos = POSITIONS[i] ?? { x: 50, y: 50 };
                  const color = t.momentum === "rising"
                    ? "var(--acid)"
                    : t.momentum === "fading"
                      ? "oklch(0.65 0.24 25)"
                      : "var(--cyan-glow)";
                  const highlighted = highlightClusterId === t.id;
                  return (
                    <Link
                      key={t.id}
                      to="/trends"
                      search={{ tab: "themes", cluster: t.id }}
                      className={clsx(
                        "absolute -translate-x-1/2 -translate-y-1/2 rounded-full flex items-center justify-center text-center transition hover:scale-110 cursor-pointer",
                        highlighted && "ring-2 ring-primary glow-cyan z-10",
                      )}
                      style={{
                        left: `${pos.x}%`,
                        top: `${pos.y}%`,
                        width: size,
                        height: size,
                        background: `radial-gradient(circle, color-mix(in oklab, ${color} 35%, transparent), color-mix(in oklab, ${color} 5%, transparent))`,
                        border: `1px solid color-mix(in oklab, ${color} 60%, transparent)`,
                        boxShadow: `0 0 30px -5px color-mix(in oklab, ${color} 50%, transparent)`,
                      }}
                    >
                      <div className="px-2">
                        <div className="text-xs font-medium leading-tight mt-0.5 text-foreground">{t.label}</div>
                        <div className="font-mono text-[10px] mt-1" style={{ color }}>
                          {t.velocityPct > 0 ? "+" : ""}{t.velocityPct}%
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </Panel>

            <Panel title="MOMENTUM_LEGEND">
              <div className="p-4 space-y-3 font-mono text-xs">
                <div className="flex items-center gap-3">
                  <div className="size-3 rounded-full bg-accent glow-acid" />
                  <span className="text-accent text-glow-acid">RISING</span>
                  <span className="ml-auto text-muted-foreground">{clusters.filter((t) => t.momentum === "rising").length}</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="size-3 rounded-full bg-primary glow-cyan" />
                  <span className="text-primary text-glow-cyan">STABLE</span>
                  <span className="ml-auto text-muted-foreground">{clusters.filter((t) => t.momentum === "stable").length}</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="size-3 rounded-full bg-destructive" />
                  <span className="text-destructive">FADING</span>
                  <span className="ml-auto text-muted-foreground">{clusters.filter((t) => t.momentum === "fading").length}</span>
                </div>
              </div>
            </Panel>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {clusters.map((t) => {
              const Icon = t.momentum === "rising" ? TrendingUp : t.momentum === "fading" ? TrendingDown : Minus;
              const colorClass = t.momentum === "rising"
                ? "text-accent text-glow-acid border-accent/30"
                : t.momentum === "fading"
                  ? "text-destructive border-destructive/30"
                  : "text-primary text-glow-cyan border-primary/30";
              const pct = Math.min(100, (t.signalCount / max) * 100);
              const highlighted = highlightClusterId === t.id;
              return (
                <Link key={t.id} to="/trends" search={{ tab: "themes", cluster: t.id }} scroll={false}>
                  <div className={`relative bg-card/60 border p-4 hover:glow-cyan transition rounded-sm scroll-mt-24 ${colorClass.split(" ").pop()} ${highlighted ? "ring-2 ring-primary" : ""}`}>
                    <div className="flex items-start justify-between">
                      <div className="flex-1 min-w-0 pr-2">
                        <div className="font-mono text-[10px] text-muted-foreground tracking-widest">{t.weekIso}</div>
                        <div className="font-display text-lg mt-1 truncate text-foreground">{t.label}</div>
                        {t.description && (
                          <div className="text-xs text-muted-foreground mt-1 line-clamp-2">{t.description}</div>
                        )}
                      </div>
                      <Icon className={`size-5 shrink-0 ${colorClass.split(" ").slice(0, -1).join(" ")}`} />
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-2 font-mono text-[10px]">
                      <div>
                        <div className="text-muted-foreground">THIS_MO</div>
                        <div className="text-foreground text-base">{t.signalCount}</div>
                      </div>
                      <div>
                        <div className="text-muted-foreground">PREV_MO</div>
                        <div className="text-foreground text-base">{t.prevCount}</div>
                      </div>
                    </div>
                    <div className="mt-3 h-1 bg-secondary overflow-hidden">
                      <div
                        className="h-full"
                        style={{
                          width: `${pct}%`,
                          background: t.momentum === "rising" ? "var(--acid)" : t.momentum === "fading" ? "var(--destructive)" : "var(--cyan-glow)",
                        }}
                      />
                    </div>
                    <div className={`mt-2 font-mono text-xs ${colorClass.split(" ").slice(0, -1).join(" ")}`}>
                      {t.velocityPct > 0 ? "▲" : t.velocityPct < 0 ? "▼" : "▬"} {Math.abs(t.velocityPct)}% velocity
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </>
      )}

      {tab === "entities" && (
        <section className="space-y-3">
          <p className="font-mono text-xs text-muted-foreground">
            &gt; Entities from synthesis-worker <span className="text-primary">POST /entities/assign</span> + cohort rollups · Activity = summed weekly
            signal counts.
          </p>
          {entities.length === 0 ? (
            <Panel>
              <div className="p-12 font-mono text-sm text-center text-muted-foreground space-y-3">
                <div className="text-primary text-lg">$ select * from entity_nodes</div>
                <div>&gt; No entities yet.</div>
                <div className="text-xs">
                  Apply migration <span className="text-primary">0009_entity_trends</span> and run ingestion; assignment hooks from ingest.
                </div>
              </div>
            </Panel>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {entities.map((e) => (
                <Link key={e.id} to="/trends/entities/$entityId" params={{ entityId: e.id }} className="block">
                  <div className="border border-border bg-card/60 p-5 hover:border-primary/40 hover:glow-cyan transition rounded-sm">
                    <div className="font-mono text-[10px] text-primary tracking-wider">{e.kind}</div>
                    <h3 className="font-display text-lg text-foreground mt-1 leading-snug">{e.name}</h3>
                    <div className="mt-3 font-mono text-[10px] text-muted-foreground">{e.activity} signal-weeks tracked</div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
