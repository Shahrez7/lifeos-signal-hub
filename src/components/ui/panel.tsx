import { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Panel({
  title,
  meta,
  children,
  className,
  glow,
}: {
  title?: string;
  meta?: string;
  children: ReactNode;
  className?: string;
  glow?: boolean;
}) {
  return (
    <div className={cn(
      "relative bg-card/60 border border-border rounded-sm overflow-hidden",
      glow && "glow-cyan",
      className
    )}>
      {title && (
        <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-secondary/30 font-mono text-[10px] tracking-widest text-muted-foreground">
          <span>// {title}</span>
          {meta && <span className="text-primary">{meta}</span>}
        </div>
      )}
      <div className="relative">{children}</div>
    </div>
  );
}
