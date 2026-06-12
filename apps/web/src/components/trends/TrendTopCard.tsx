import Link from "next/link";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  categoryStyle,
  formatSignalCount,
  inferTrendCategory,
  strengthScore,
  type TrendCluster,
} from "@/lib/trend-display";
import { TrendSparkline } from "./TrendSparkline";
import { StatusBadge } from "@/components/ui/status-badge";

export function TrendTopCard({
  cluster,
  rank,
  highlighted,
}: {
  cluster: TrendCluster;
  rank: number;
  highlighted?: boolean;
}) {
  const category = inferTrendCategory(cluster.label, cluster.description);
  const style = categoryStyle(category);
  const strength = strengthScore(cluster.velocityPct, cluster.momentum);
  const MomentumIcon =
    cluster.momentum === "rising" ? TrendingUp : cluster.momentum === "fading" ? TrendingDown : Minus;
  const momentumVariant =
    cluster.momentum === "rising" ? "success" : cluster.momentum === "fading" ? "destructive" : "default";

  return (
    <Link href={`/app/trends?tab=themes&cluster=${cluster.id}`}>
      <article
        id={`cluster-${cluster.id}`}
        className={cn(
          "scroll-mt-24",
          "group flex flex-col gap-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-card)] p-5 md:p-6 shadow-[var(--shadow-card)] transition duration-200",
          "hover:shadow-[var(--shadow-card-hover)] hover:border-[var(--color-border-strong)]",
          highlighted && "ring-2 ring-[var(--color-accent)]",
        )}
      >
        <div className="flex flex-col md:flex-row md:items-center gap-5">
          <div className="flex items-start gap-4 min-w-0 flex-1">
            <span className="text-2xl font-bold text-[var(--color-muted-foreground)]/40 tabular-nums w-8 shrink-0">
              {rank}
            </span>
            <div
              className={cn(
                "flex size-12 shrink-0 items-center justify-center rounded-[var(--radius-md)] font-bold text-sm",
                style.iconBg,
              )}
            >
              {category.slice(0, 2)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span
                  className={cn(
                    "text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded",
                    style.bg,
                  )}
                >
                  {category}
                </span>
                <StatusBadge variant={momentumVariant}>
                  <MomentumIcon className="size-3 inline mr-0.5" />
                  {cluster.velocityPct > 0 ? "+" : ""}
                  {cluster.velocityPct}%
                </StatusBadge>
              </div>
              <h3 className="text-lg font-semibold text-[var(--color-foreground)] leading-snug group-hover:text-[var(--color-accent)] transition">
                {cluster.label}
              </h3>
              {cluster.description && (
                <p className="mt-1.5 text-sm text-[var(--color-muted-foreground)] line-clamp-2 leading-relaxed">
                  {cluster.description}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-6 md:gap-8 shrink-0 md:pl-4 md:border-l border-[var(--color-border)]">
            <div className="hidden sm:block w-[100px] md:w-[120px] h-9 opacity-90">
              <TrendSparkline
                momentum={cluster.momentum}
                velocityPct={cluster.velocityPct}
                className="w-full h-full"
              />
            </div>
            <div className="text-center">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
                Strength
              </div>
              <div
                className={cn(
                  "mt-1 flex size-11 items-center justify-center rounded-full text-sm font-bold tabular-nums",
                  strength >= 75
                    ? "bg-[var(--color-success-muted)] text-[var(--color-success)]"
                    : "bg-[var(--color-accent-muted)] text-[var(--color-accent)]",
                )}
              >
                {strength}
              </div>
            </div>
            <div className="text-center min-w-[4rem]">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
                Signals
              </div>
              <div className="mt-1 text-xl font-bold tabular-nums text-[var(--color-foreground)]">
                {formatSignalCount(cluster.signalCount)}
              </div>
            </div>
          </div>
        </div>
      </article>
    </Link>
  );
}
