import { cn } from "@/lib/cn";

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-[var(--radius-lg)] border border-dashed border-[var(--color-border)] bg-[var(--color-card)] px-8 py-16 text-center",
        className,
      )}
    >
      {icon && <div className="mb-4 text-[var(--color-muted-foreground)] opacity-60">{icon}</div>}
      <h3 className="text-base font-semibold text-[var(--color-foreground)]">{title}</h3>
      {description && <p className="mt-2 max-w-sm text-sm text-[var(--color-muted-foreground)]">{description}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
