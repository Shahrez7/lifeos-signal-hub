import Link from "next/link";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import { clsx } from "clsx";
import type { TrendingCluster } from "@/lib/signals";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const MOMENTUM = {
  rising: { icon: TrendingUp, color: "text-[var(--color-success)]", label: "Rising" },
  stable: { icon: Minus, color: "text-[var(--color-muted-foreground)]", label: "Stable" },
  fading: { icon: TrendingDown, color: "text-[var(--color-destructive)]", label: "Fading" },
} as const;

export function TrendingClustersSidebar({ clusters }: { clusters: TrendingCluster[] }) {
  if (clusters.length === 0) return null;

  return (
    <aside data-testid="trending-clusters-sidebar" className="hidden lg:block w-72 shrink-0">
      <Card className="sticky top-28">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Trending clusters</CardTitle>
          <p className="text-xs text-[var(--color-muted-foreground)]">Momentum from the last 7 days</p>
        </CardHeader>
        <CardContent className="pt-0 space-y-2">
          <ul className="space-y-2">
            {clusters.map((c) => {
              const m = MOMENTUM[c.momentum as keyof typeof MOMENTUM] ?? MOMENTUM.stable;
              const Icon = m.icon;
              return (
                <li key={c.id}>
                  <Link
                    href="/sign-up"
                    className="block rounded-[var(--radius-md)] border border-[var(--color-border)] p-3 hover:border-[var(--color-accent)]/40 hover:bg-[var(--color-muted)]/50 transition"
                    title="Sign up to explore trends in-app"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-medium text-[var(--color-foreground)] line-clamp-2">{c.label}</span>
                      <Icon className={clsx("size-3.5 shrink-0 mt-0.5", m.color)} />
                    </div>
                    <div className="flex items-center gap-2 mt-1.5 text-xs text-[var(--color-muted-foreground)]">
                      <span className={m.color}>{m.label}</span>
                      <span>·</span>
                      <span>
                        {c.velocityPct > 0 ? "+" : ""}
                        {c.velocityPct}%
                      </span>
                      <span>·</span>
                      <span>{c.signalCount} signals</span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
          <Link href="/sign-up" className="block text-center text-xs font-medium text-[var(--color-accent)] hover:underline pt-2">
            Unlock full trend analysis
          </Link>
        </CardContent>
      </Card>
    </aside>
  );
}
