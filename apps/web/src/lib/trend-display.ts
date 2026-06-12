export type TrendCluster = {
  id: string;
  label: string;
  momentum: string;
  velocityPct: number;
  signalCount: number;
  description: string | null;
  weekIso: string;
};

export type TrendCategory =
  | "FRAMEWORK"
  | "INFRASTRUCTURE"
  | "ENTERPRISE"
  | "RESEARCH"
  | "TECHNIQUE"
  | "MARKET";

const CATEGORY_STYLES: Record<
  TrendCategory,
  { bg: string; text: string; iconBg: string }
> = {
  FRAMEWORK: {
    bg: "bg-[var(--color-accent-muted)] text-[var(--color-accent)]",
    text: "text-[var(--color-accent)]",
    iconBg: "bg-[var(--color-accent-muted)] text-[var(--color-accent)]",
  },
  INFRASTRUCTURE: {
    bg: "bg-sky-50 text-sky-700",
    text: "text-sky-700",
    iconBg: "bg-sky-100 text-sky-600",
  },
  ENTERPRISE: {
    bg: "bg-amber-50 text-amber-800",
    text: "text-amber-800",
    iconBg: "bg-amber-100 text-amber-700",
  },
  RESEARCH: {
    bg: "bg-[var(--color-ai-muted)] text-[var(--color-ai)]",
    text: "text-[var(--color-ai)]",
    iconBg: "bg-[var(--color-ai-muted)] text-[var(--color-ai)]",
  },
  TECHNIQUE: {
    bg: "bg-emerald-50 text-emerald-700",
    text: "text-emerald-700",
    iconBg: "bg-emerald-100 text-emerald-600",
  },
  MARKET: {
    bg: "bg-[var(--color-muted)] text-[var(--color-muted-foreground)]",
    text: "text-[var(--color-muted-foreground)]",
    iconBg: "bg-[var(--color-muted)] text-[var(--color-muted-foreground)]",
  },
};

export function inferTrendCategory(label: string, description?: string | null): TrendCategory {
  const text = `${label} ${description ?? ""}`.toLowerCase();
  if (/framework|orchestrat|langgraph|agent swarm|multi-agent/.test(text)) return "FRAMEWORK";
  if (/gpu|inference|infra|kv-cache|pricing|blackwell|serverless|cluster/.test(text)) return "INFRASTRUCTURE";
  if (/enterprise|copilot|fortune|governance|eu ai|rollout|seat/.test(text)) return "ENTERPRISE";
  if (/model|llm|context|open|oss|mistral|reasoning|gemini/.test(text)) return "RESEARCH";
  if (/rag|automation|browser|rpa|workflow/.test(text)) return "TECHNIQUE";
  return "MARKET";
}

export function categoryStyle(category: TrendCategory) {
  return CATEGORY_STYLES[category];
}

/** Higher = more prominent in "Top trends" */
export function trendRankScore(c: Pick<TrendCluster, "velocityPct" | "signalCount" | "momentum">): number {
  const momentumBoost = c.momentum === "rising" ? 12 : c.momentum === "fading" ? -8 : 0;
  return c.velocityPct + momentumBoost + Math.min(c.signalCount, 20) * 2;
}

export function strengthScore(velocityPct: number, momentum: string): number {
  const base = 58 + velocityPct * 0.85;
  const adj = momentum === "rising" ? 8 : momentum === "fading" ? -10 : 0;
  return Math.min(99, Math.max(35, Math.round(base + adj)));
}

export function strengthLabel(avgVelocity: number): string {
  if (avgVelocity >= 25) return "Strong";
  if (avgVelocity >= 8) return "Moderate";
  return "Building";
}

export function formatSignalCount(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
}

export function summarizeClusters(clusters: TrendCluster[]) {
  const rising = clusters.filter((c) => c.momentum === "rising");
  const stable = clusters.filter((c) => c.momentum === "stable");
  const fading = clusters.filter((c) => c.momentum === "fading");
  const emerging = rising.filter((c) => c.velocityPct >= 15).length;
  const totalSignals = clusters.reduce((s, c) => s + c.signalCount, 0);
  const avgVelocity =
    clusters.length > 0
      ? Math.round(clusters.reduce((s, c) => s + c.velocityPct, 0) / clusters.length)
      : 0;

  return {
    total: clusters.length,
    rising: rising.length,
    stable: stable.length,
    fading: fading.length,
    emerging,
    totalSignals,
    avgVelocity,
    strength: strengthLabel(avgVelocity),
  };
}
