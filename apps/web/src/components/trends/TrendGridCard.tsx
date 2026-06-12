import Link from "next/link";
import { cn } from "@/lib/cn";
import {
  categoryStyle,
  formatSignalCount,
  inferTrendCategory,
  strengthScore,
  type TrendCluster,
} from "@/lib/trend-display";
import { TrendSparkline } from "./TrendSparkline";

export function TrendGridCard({
  cluster,
  highlighted,
}: {
  cluster: TrendCluster;
  highlighted?: boolean;
}) {
  const category = inferTrendCategory(cluster.label, cluster.description);
  const style = categoryStyle(category);
  const strength = strengthScore(cluster.velocityPct, cluster.momentum);

  return (
    <Link href={`/app/trends?tab=themes&cluster=${cluster.id}`}>
      <article
        id={`cluster-${cluster.id}`}
        className={cn(
          "scroll-mt-24",
          "flex flex-col h-full rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-card)] p-4 shadow-[var(--shadow-card)] transition duration-200",
          "hover:shadow-[var(--shadow-card-hover)]",
          highlighted && "ring-2 ring-[var(--color-accent)]",
        )}
      >
        <div className="flex items-start justify-between gap-2 mb-3">
          <div
            className={cn(
              "flex size-9 items-center justify-center rounded-[var(--radius-md)] text-xs font-bold",
              style.iconBg,
            )}
          >
            {category.slice(0, 2)}
          </div>
          <span
            className={cn(
              "text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded",
              style.bg,
            )}
          >
            {category}
          </span>
        </div>
        <h3 className="text-sm font-semibold text-[var(--color-foreground)] leading-snug line-clamp-2 mb-1">
          {cluster.label}
        </h3>
        {cluster.description && (
          <p className="text-xs text-[var(--color-muted-foreground)] line-clamp-2 mb-3 flex-1">
            {cluster.description}
          </p>
        )}
        <div className="h-7 mb-3 opacity-80">
          <TrendSparkline
            momentum={cluster.momentum}
            velocityPct={cluster.velocityPct}
            className="w-full h-full"
          />
        </div>
        <div className="flex items-center justify-between text-xs border-t border-[var(--color-border)] pt-3">
          <span className="font-semibold text-[var(--color-success)] tabular-nums">
            {cluster.velocityPct > 0 ? "+" : ""}
            {cluster.velocityPct}%
          </span>
          <span className="text-[var(--color-muted-foreground)]">
            <span className="font-semibold text-[var(--color-foreground)]">{strength}</span> ·{" "}
            {formatSignalCount(cluster.signalCount)} sig
          </span>
        </div>
      </article>
    </Link>
  );
}
