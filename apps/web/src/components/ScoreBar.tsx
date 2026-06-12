import { cn } from "@/lib/cn";

export function ScoreBar({ score }: { score: number | null }) {
  if (score == null) {
    return (
      <div className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]" title="Scoring pending">
        <div className="flex gap-0.5" aria-hidden>
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="h-3 w-2 rounded-[2px] bg-[var(--color-border)]" />
          ))}
        </div>
        <span className="font-medium">—</span>
      </div>
    );
  }
  const pct = Math.min(100, Math.max(0, score));
  const filled = Math.round(pct / 10);
  const fillColor =
    pct >= 70
      ? "bg-[var(--color-success)]"
      : pct >= 40
        ? "bg-[var(--color-warning)]"
        : "bg-[var(--color-destructive)]";
  const textColor =
    pct >= 70
      ? "text-[var(--color-success)]"
      : pct >= 40
        ? "text-[var(--color-warning)]"
        : "text-[var(--color-destructive)]";

  return (
    <div className="flex items-center gap-2" title={`Score ${pct}`}>
      <div className="flex gap-0.5" aria-hidden>
        {Array.from({ length: 10 }).map((_, i) => (
          <div
            key={i}
            className={cn(
              "h-3 w-2 rounded-[2px]",
              i < filled ? fillColor : "bg-[var(--color-border)]",
            )}
          />
        ))}
      </div>
      <span className={cn("text-xs font-semibold tabular-nums", textColor)}>{pct}</span>
    </div>
  );
}
