import Link from "next/link";
import { Building2, Package, Cpu } from "lucide-react";
import { MetricCard } from "@/components/ui/metric-card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatSignalCount } from "@/lib/trend-display";
import { cn } from "@/lib/cn";

export type EntityRow = {
  id: string;
  name: string;
  kind: string;
  activity: number;
};

const KIND_ICON: Record<string, typeof Building2> = {
  company: Building2,
  product: Package,
  technology: Cpu,
};

const KIND_STYLE: Record<string, string> = {
  company: "bg-sky-50 text-sky-700",
  product: "bg-[var(--color-ai-muted)] text-[var(--color-ai)]",
  technology: "bg-emerald-50 text-emerald-700",
};

export function TrendsEntitiesView({ entities }: { entities: EntityRow[] }) {
  if (entities.length === 0) {
    return (
      <EmptyState
        title="No entities yet"
        description="Apply migration 0009_entity_trends and run ingestion so entity assignment can populate this view."
      />
    );
  }

  const top = entities.slice(0, 5);
  const rest = entities.slice(5);
  const totalActivity = entities.reduce((s, e) => s + e.activity, 0);
  const companies = entities.filter((e) => e.kind === "company").length;
  const products = entities.filter((e) => e.kind === "product").length;

  return (
    <div className="space-y-10 animate-fade-in">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <MetricCard label="Entities tracked" value={entities.length} hint="Companies, products, tech" accent="blue" />
        <MetricCard label="Most active" value={top[0]?.name ?? "—"} hint="By signal-week volume" accent="green" />
        <MetricCard label="Companies" value={companies} hint={`${products} products`} accent="purple" />
        <MetricCard label="Signal-weeks" value={formatSignalCount(totalActivity)} hint="Summed activity" />
      </div>

      <section>
        <h2 className="text-xl font-bold text-[var(--color-foreground)] mb-1">Top entities</h2>
        <p className="text-sm text-[var(--color-muted-foreground)] mb-5">
          Who and what is driving the most signal activity in your pipeline.
        </p>
        <div className="space-y-3">
          {top.map((e, i) => {
            const Icon = KIND_ICON[e.kind] ?? Building2;
            const badge = KIND_STYLE[e.kind] ?? "bg-[var(--color-muted)] text-[var(--color-muted-foreground)]";
            return (
              <Link key={e.id} href={`/app/trends/entities/${e.id}`}>
                <article className="flex items-center gap-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-card)] p-5 shadow-[var(--shadow-card)] hover:shadow-[var(--shadow-card-hover)] transition">
                  <span className="text-xl font-bold text-[var(--color-muted-foreground)]/40 w-6 tabular-nums">
                    {i + 1}
                  </span>
                  <div className={cn("flex size-11 items-center justify-center rounded-[var(--radius-md)]", badge)}>
                    <Icon className="size-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <StatusBadge variant="info" className="mb-1">
                      {e.kind}
                    </StatusBadge>
                    <h3 className="font-semibold text-[var(--color-foreground)] truncate">{e.name}</h3>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[10px] uppercase tracking-wide text-[var(--color-muted-foreground)]">
                      Activity
                    </div>
                    <div className="text-lg font-bold tabular-nums">{e.activity}</div>
                  </div>
                </article>
              </Link>
            );
          })}
        </div>
      </section>

      {rest.length > 0 && (
        <section>
          <h2 className="text-lg font-semibold text-[var(--color-foreground)] mb-4">All entities</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {rest.map((e) => {
              const Icon = KIND_ICON[e.kind] ?? Building2;
              const badge = KIND_STYLE[e.kind] ?? "bg-[var(--color-muted)]";
              return (
                <Link key={e.id} href={`/app/trends/entities/${e.id}`}>
                  <article className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-card)] p-4 shadow-[var(--shadow-card)] hover:shadow-[var(--shadow-card-hover)] transition h-full">
                    <div className={cn("inline-flex size-9 items-center justify-center rounded-[var(--radius-md)] mb-3", badge)}>
                      <Icon className="size-4" />
                    </div>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--color-muted-foreground)] mb-1">
                      {e.kind}
                    </p>
                    <h3 className="text-sm font-semibold line-clamp-2">{e.name}</h3>
                    <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                      <span className="font-semibold text-[var(--color-foreground)]">{e.activity}</span> signal-weeks
                    </p>
                  </article>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
