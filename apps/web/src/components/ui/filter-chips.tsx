import Link from "next/link";
import { cn } from "@/lib/cn";

export function FilterChips({
  items,
  active,
  buildHref,
  className,
}: {
  items: string[];
  active: string;
  buildHref: (item: string) => string;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {items.map((item) => {
        const isActive = item === active;
        return (
          <Link
            key={item}
            href={buildHref(item)}
            className={cn(
              "inline-flex h-9 items-center rounded-[var(--radius-md)] px-3 text-sm font-medium transition duration-150",
              isActive
                ? "bg-[var(--color-accent-muted)] text-[var(--color-accent)]"
                : "bg-transparent text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)] hover:text-[var(--color-foreground)]",
            )}
          >
            {item}
          </Link>
        );
      })}
    </div>
  );
}
