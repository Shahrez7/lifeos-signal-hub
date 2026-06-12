export function ScoreBadge({ score }: { score: number }) {
  const tier =
    score >= 80 ? { label: "HIGH", color: "text-accent border-accent/40 bg-accent/10 text-glow-acid" }
    : score >= 65 ? { label: "MID", color: "text-[oklch(0.85_0.18_90)] border-[oklch(0.85_0.18_90)]/40 bg-[oklch(0.85_0.18_90)]/10" }
    : { label: "NOISE", color: "text-destructive border-destructive/40 bg-destructive/10" };

  return (
    <div className={`inline-flex items-center gap-2 px-2 py-0.5 rounded-sm border font-mono text-[10px] tracking-wider ${tier.color}`}>
      <span className="font-bold">{score.toString().padStart(3, "0")}</span>
      <span className="opacity-70">{tier.label}</span>
    </div>
  );
}
