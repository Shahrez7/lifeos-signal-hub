import { cn } from "@/lib/cn";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "destructive" | "pro";
export type ButtonSize = "default" | "lg";

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    "bg-[var(--color-primary)] text-[var(--color-primary-foreground)] shadow-[var(--shadow-btn)] hover:shadow-[var(--shadow-btn-hover)] hover:-translate-y-0.5 active:translate-y-0",
  secondary:
    "bg-white text-[var(--color-foreground)] border border-[#DDE5EF] shadow-sm hover:bg-[var(--color-muted)] hover:border-[var(--color-border-strong)] hover:-translate-y-0.5",
  ghost:
    "bg-transparent text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] hover:bg-[var(--color-muted)]",
  destructive:
    "bg-[var(--color-destructive)] text-[var(--color-destructive-foreground)] hover:opacity-90",
  pro: "bg-white text-[var(--color-primary)] font-semibold shadow-lg hover:bg-white/95 hover:-translate-y-0.5",
};

const sizeStyles: Record<ButtonSize, string> = {
  default: "h-11 px-[22px] text-[15px]",
  lg: "h-12 px-6 text-base",
};

const base =
  "inline-flex items-center justify-center gap-2 font-semibold rounded-[var(--radius-btn)] transition-all duration-200 disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2";

export function buttonVariants({
  variant = "primary",
  size = "default",
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}) {
  return cn(base, variantStyles[variant], sizeStyles[size], className);
}
