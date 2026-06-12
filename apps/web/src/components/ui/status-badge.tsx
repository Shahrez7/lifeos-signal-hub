import { cn } from "@/lib/cn";

const styles = {
  default: "bg-[var(--color-muted)] text-[var(--color-muted-foreground)]",
  success: "bg-[var(--color-success-muted)] text-[var(--color-success)]",
  warning: "bg-[var(--color-warning-muted)] text-[var(--color-warning)]",
  info: "bg-[var(--color-accent-muted)] text-[var(--color-accent)]",
  ai: "bg-[var(--color-ai-muted)] text-[var(--color-ai)]",
  destructive: "bg-red-50 text-[var(--color-destructive)]",
};

export function StatusBadge({
  children,
  variant = "default",
  className,
}: {
  children: React.ReactNode;
  variant?: keyof typeof styles;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide",
        styles[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}
