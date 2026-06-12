import Link from "next/link";
import { cn } from "@/lib/cn";

export function TabNav({
  items,
  className,
}: {
  items: { href: string; label: string; active: boolean }[];
  className?: string;
}) {
  return (
    <nav className={cn("flex gap-1 border-b border-[var(--color-border)]", className)}>
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={cn(
            "relative px-4 py-2.5 text-sm font-medium transition duration-150 -mb-px",
            item.active
              ? "text-[var(--color-accent)] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-[var(--color-accent)]"
              : "text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]",
          )}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
