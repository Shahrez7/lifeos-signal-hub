"use client";

import { Search, Bell } from "lucide-react";
import { SignOutButton } from "@/components/SignOutButton";
import { PLAN_LABELS, type PlanKey } from "@/lib/plans";
import { StatusBadge } from "@/components/ui/status-badge";

export function AppTopBar({
  email,
  plan,
  title = "Workspace",
}: {
  email: string;
  plan: string;
  title?: string;
}) {
  const planLabel = PLAN_LABELS[plan as PlanKey] ?? plan;
  const initial = email?.[0]?.toUpperCase() ?? "?";

  return (
    <header className="sticky top-0 z-40 flex h-[72px] shrink-0 items-center gap-6 border-b border-[var(--color-border)] bg-white/95 backdrop-blur-md px-6 shadow-[0_1px_0_rgba(15,23,42,0.04)]">
      {/* Workspace title — left */}
      <div className="hidden lg:block shrink-0 min-w-[140px]">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">Workspace</p>
        <p className="text-base font-bold text-[var(--color-foreground)]">{title}</p>
      </div>

      {/* Search — center */}
      <div className="relative flex-1 max-w-[420px] mx-auto">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--color-muted-foreground)] pointer-events-none" />
        <input
          type="search"
          placeholder="Search signals, entities, watchlists…"
          className="h-11 w-full rounded-[var(--radius-btn)] border border-[var(--color-border)] bg-[var(--color-muted)]/50 pl-10 pr-4 text-[15px] text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]/25 focus:border-[var(--color-accent)]/30"
          aria-label="Search"
        />
      </div>

      {/* Status + account — far right */}
      <div className="flex shrink-0 items-center gap-3 ml-auto">
        <StatusBadge variant="success" className="hidden sm:inline-flex normal-case">
          <span className="size-1.5 rounded-full bg-[var(--color-success)] mr-1.5 pulse-live" />
          Live
        </StatusBadge>
        <span className="hidden xl:inline text-xs font-semibold text-[var(--color-muted-foreground)] px-2.5 py-1 rounded-lg bg-[var(--color-muted)] border border-[var(--color-border)]">
          {planLabel}
        </span>
        <button
          type="button"
          className="flex size-10 items-center justify-center rounded-[var(--radius-btn)] border border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)] hover:text-[var(--color-foreground)] transition"
          aria-label="Notifications"
        >
          <Bell className="size-4" />
        </button>
        <div
          className="hidden md:flex size-9 items-center justify-center rounded-full bg-gradient-to-br from-[var(--color-accent)] to-[var(--color-ai)] text-sm font-bold text-white"
          title={email}
        >
          {initial}
        </div>
        <div className="flex md:hidden items-center gap-2">
          <div
            className="flex size-8 items-center justify-center rounded-full bg-gradient-to-br from-[var(--color-accent)] to-[var(--color-ai)] text-xs font-bold text-white"
            title={email}
          >
            {initial}
          </div>
          <SignOutButton />
        </div>
      </div>
    </header>
  );
}
