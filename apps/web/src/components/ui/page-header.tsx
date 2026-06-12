import { cn } from "@/lib/cn";
import { StatusBadge } from "./status-badge";

type PageHeaderProps = {
  title: string;
  description?: string;
  badge?: { label: string; variant?: "default" | "success" | "warning" | "info" | "ai" };
  breadcrumbs?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
};

export function PageHeader({ title, description, badge, breadcrumbs, actions, className }: PageHeaderProps) {
  return (
    <header
      className={cn(
        "flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between mb-8 pb-6 border-b border-[var(--color-border)]",
        className,
      )}
    >
      <div className="min-w-0 space-y-2">
        {breadcrumbs}
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[28px] md:text-[32px] font-bold tracking-tight text-[var(--color-foreground)] leading-tight">
            {title}
          </h1>
          {badge && <StatusBadge variant={badge.variant}>{badge.label}</StatusBadge>}
        </div>
        {description && (
          <p className="text-[15px] text-[var(--color-muted-foreground)] max-w-2xl leading-relaxed">{description}</p>
        )}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  );
}

export function PageContainer({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("mx-auto w-full max-w-[1440px] px-6 py-8 md:px-8", className)}>
      {children}
    </div>
  );
}
