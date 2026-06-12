import { cn } from "@/lib/cn";

export function MetricCard({
  label,
  value,
  hint,
  className,
  accent,
}: {
  label: string;
  value: string | number;
  hint?: string;
  className?: string;
  accent?: "blue" | "green" | "purple";
}) {
  const accentBorder =
    accent === "green"
      ? "border-l-[var(--color-success)]"
      : accent === "purple"
        ? "border-l-[var(--color-ai)]"
        : accent === "blue"
          ? "border-l-[var(--color-accent)]"
          : "border-l-transparent";

  return (
    <div
      className={cn(
        "rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-card)] px-5 py-4 shadow-[var(--shadow-card)] border-l-4 card-lift",
        accentBorder,
        className,
      )}
    >
      <div className="text-[13px] font-medium text-[var(--color-muted-foreground)]">{label}</div>
      <div className="mt-1 text-2xl font-bold tracking-tight text-[var(--color-foreground)]">{value}</div>
      {hint && <div className="mt-1 text-[13px] text-[var(--color-muted-foreground)]">{hint}</div>}
    </div>
  );
}
