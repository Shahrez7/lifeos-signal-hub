import { TrendingUp, TrendingDown, Minus, Layers, Zap, Activity } from "lucide-react";
import { ClusterMap } from "@/components/ClusterMap";
import { MetricCard } from "@/components/ui/metric-card";
import { EmptyState } from "@/components/ui/empty-state";
import {
  summarizeClusters,
  trendRankScore,
  type TrendCluster,
} from "@/lib/trend-display";
import { TrendTopCard } from "./TrendTopCard";
import { TrendGridCard } from "./TrendGridCard";
import { StatusBadge } from "@/components/ui/status-badge";

const MOMENTUM_SECTION = {
  rising: { icon: TrendingUp, variant: "success" as const, label: "Rising themes", subtitle: "Accelerating signal volume" },
  stable: { icon: Minus, variant: "default" as const, label: "Stable themes", subtitle: "Holding steady this period" },
  fading: { icon: TrendingDown, variant: "destructive" as const, label: "Fading themes", subtitle: "Cooling or consolidating" },
};

export function TrendsThemesView({
  clusters,
  highlightId,
}: {
  clusters: TrendCluster[];
  highlightId?: string;
}) {
  if (clusters.length === 0) {
    return (
      <EmptyState
        title="No clusters yet"
        description="Run ingestion and clustering from the internal dashboard once you have enough embedded signals."
      />
    );
  }

  const summary = summarizeClusters(clusters);
  const ranked = [...clusters].sort((a, b) => trendRankScore(b) - trendRankScore(a));
  const topTrends = ranked.slice(0, 5);
  const topIds = new Set(topTrends.map((c) => c.id));

  const byMomentum = {
    rising: clusters.filter((c) => c.momentum === "rising" && !topIds.has(c.id)),
    stable: clusters.filter((c) => c.momentum === "stable" && !topIds.has(c.id)),
    fading: clusters.filter((c) => c.momentum === "fading" && !topIds.has(c.id)),
  };

  return (
    <div className="space-y-10 animate-fade-in">
      {/* At-a-glance metrics */}
      <section aria-label="Trend summary">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          <MetricCard
            label="Active themes"
            value={summary.total}
            hint={`${summary.rising} rising · ${summary.stable} stable`}
            accent="blue"
          />
          <MetricCard
            label="Emerging"
            value={summary.emerging}
            hint="Rising with strong velocity"
            accent="green"
          />
          <MetricCard
            label="Signal strength"
            value={summary.strength}
            hint={`Avg velocity +${summary.avgVelocity}%`}
            accent="purple"
          />
          <MetricCard
            label="Tracked signals"
            value={summary.totalSignals}
            hint="Across all theme clusters"
          />
          <MetricCard
            label="Cooling"
            value={summary.fading}
            hint="Themes losing momentum"
            className="col-span-2 md:col-span-1"
          />
        </div>
      </section>

      {/* Visual map — secondary, smaller context */}
      <section aria-label="Cluster map">
        <div className="flex items-center gap-2 mb-4">
          <Layers className="size-4 text-[var(--color-muted-foreground)]" />
          <h2 className="text-sm font-semibold text-[var(--color-foreground)]">Momentum map</h2>
          <span className="text-xs text-[var(--color-muted-foreground)]">Size = signal volume · color = direction</span>
        </div>
        <ClusterMap
          clusters={clusters.map((c) => ({
            id: c.id,
            label: c.label,
            momentum: c.momentum,
            velocityPct: c.velocityPct,
            signalCount: c.signalCount,
          }))}
          highlightId={highlightId}
        />
      </section>

      {/* Top trends — large, scannable rows */}
      <section aria-label="Top trends">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <div className="flex items-center gap-2">
              <Zap className="size-5 text-[var(--color-accent)]" />
              <h2 className="text-xl font-bold text-[var(--color-foreground)]">Top trends</h2>
            </div>
            <p className="text-sm text-[var(--color-muted-foreground)] mt-1 max-w-xl">
              Highest-impact themes right now — ranked by velocity, momentum, and signal volume.
            </p>
          </div>
          <StatusBadge variant="info">{topTrends.length} highlighted</StatusBadge>
        </div>
        <div className="space-y-4">
          {topTrends.map((cluster, i) => (
            <TrendTopCard
              key={cluster.id}
              cluster={cluster}
              rank={i + 1}
              highlighted={highlightId === cluster.id}
            />
          ))}
        </div>
      </section>

      {/* All other trends — compact grid by momentum */}
      <section aria-label="All trends">
        <div className="flex items-center gap-2 mb-6">
          <Activity className="size-5 text-[var(--color-muted-foreground)]" />
          <h2 className="text-xl font-bold text-[var(--color-foreground)]">All themes</h2>
        </div>

        {(["rising", "stable", "fading"] as const).map((momentum) => {
          const list = byMomentum[momentum];
          if (!list.length) return null;
          const cfg = MOMENTUM_SECTION[momentum];
          const Icon = cfg.icon;
          return (
            <div key={momentum} className="mb-10 last:mb-0">
              <div className="flex flex-wrap items-center gap-3 mb-4 pb-3 border-b border-[var(--color-border)]">
                <StatusBadge variant={cfg.variant}>
                  <Icon className="size-3 inline mr-1" />
                  {cfg.label}
                </StatusBadge>
                <span className="text-sm text-[var(--color-muted-foreground)]">{cfg.subtitle}</span>
                <span className="text-xs font-medium text-[var(--color-muted-foreground)] ml-auto">
                  {list.length} theme{list.length !== 1 ? "s" : ""}
                </span>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {list.map((cluster) => (
                  <TrendGridCard
                    key={cluster.id}
                    cluster={cluster}
                    highlighted={highlightId === cluster.id}
                  />
                ))}
              </div>
            </div>
          );
        })}

        {byMomentum.rising.length + byMomentum.stable.length + byMomentum.fading.length === 0 && (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            All themes are listed in Top trends above.
          </p>
        )}
      </section>
    </div>
  );
}
