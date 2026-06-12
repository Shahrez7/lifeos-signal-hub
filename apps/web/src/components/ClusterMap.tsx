import Link from "next/link";
import { clsx } from "clsx";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { StatusBadge } from "./ui/status-badge";

export type ClusterMapItem = {
  id: string;
  label: string;
  momentum: string;
  velocityPct: number;
  signalCount: number;
};

const POSITIONS = [
  { x: 28, y: 35 }, { x: 62, y: 28 }, { x: 80, y: 55 },
  { x: 45, y: 62 }, { x: 18, y: 70 }, { x: 70, y: 78 },
  { x: 38, y: 18 }, { x: 55, y: 45 }, { x: 25, y: 50 },
  { x: 72, y: 40 }, { x: 50, y: 80 }, { x: 85, y: 25 },
  { x: 10, y: 30 }, { x: 60, y: 65 }, { x: 35, y: 85 },
];

function momentumVariant(momentum: string): "success" | "warning" | "destructive" | "default" {
  if (momentum === "rising") return "success";
  if (momentum === "fading") return "destructive";
  return "default";
}

function bubbleColor(momentum: string): string {
  if (momentum === "rising") return "var(--color-success)";
  if (momentum === "fading") return "var(--color-destructive)";
  return "var(--color-accent)";
}

export function ClusterMap({
  clusters,
  highlightId,
}: {
  clusters: ClusterMapItem[];
  highlightId?: string;
}) {
  if (clusters.length === 0) return null;

  const max = Math.max(...clusters.map((c) => c.signalCount), 1);
  const rising = clusters.filter((c) => c.momentum === "rising").length;
  const stable = clusters.filter((c) => c.momentum === "stable").length;
  const fading = clusters.filter((c) => c.momentum === "fading").length;

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2 overflow-hidden">
        <CardHeader className="border-b border-[var(--color-border)] pb-4">
          <CardTitle>Cluster map</CardTitle>
          <StatusBadge variant="success">Live</StatusBadge>
        </CardHeader>
        <CardContent className="p-0">
          <div
            className="relative h-[400px] md:h-[480px] overflow-hidden bg-[var(--color-muted)]/50"
            style={{
              backgroundImage:
                "radial-gradient(circle at 1px 1px, var(--color-border) 1px, transparent 0)",
              backgroundSize: "24px 24px",
            }}
          >
            {clusters.slice(0, POSITIONS.length).map((cluster, i) => {
              const size = 56 + (cluster.signalCount / max) * 88;
              const pos = POSITIONS[i] ?? { x: 50, y: 50 };
              const color = bubbleColor(cluster.momentum);
              const highlighted = highlightId === cluster.id;
              return (
                <Link
                  key={cluster.id}
                  href={`/app/trends?tab=themes&cluster=${cluster.id}`}
                  className={clsx(
                    "absolute -translate-x-1/2 -translate-y-1/2 rounded-full flex items-center justify-center text-center transition duration-150 hover:scale-105",
                    highlighted && "ring-2 ring-[var(--color-accent)] ring-offset-2",
                  )}
                  style={{
                    left: `${pos.x}%`,
                    top: `${pos.y}%`,
                    width: size,
                    height: size,
                    background: `color-mix(in oklab, ${color} 12%, white)`,
                    border: `1px solid color-mix(in oklab, ${color} 35%, transparent)`,
                  }}
                >
                  <div className="px-2">
                    <div className="text-xs font-medium leading-tight text-[var(--color-foreground)]">
                      {cluster.label}
                    </div>
                    <div className="text-[10px] font-semibold mt-0.5" style={{ color }}>
                      {cluster.velocityPct > 0 ? "+" : ""}
                      {cluster.velocityPct}%
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Momentum</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {[
            { label: "Rising", count: rising, variant: "success" as const },
            { label: "Stable", count: stable, variant: "default" as const },
            { label: "Fading", count: fading, variant: "destructive" as const },
          ].map((row) => (
            <div key={row.label} className="flex items-center justify-between text-sm">
              <StatusBadge variant={row.variant}>{row.label}</StatusBadge>
              <span className="font-semibold tabular-nums">{row.count}</span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
