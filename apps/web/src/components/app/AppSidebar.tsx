"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Radio,
  TrendingUp,
  BookOpen,
  Star,
  Bookmark,
  Settings,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { PLAN_LABELS, type PlanKey } from "@/lib/plans";
import { SignOutButton } from "@/components/SignOutButton";

type NavItem = { href: string; label: string; icon: LucideIcon };

const OVERVIEW: NavItem[] = [
  { href: "/app/feed", label: "Signal Feed", icon: Radio },
  { href: "/app/trends", label: "Trends", icon: TrendingUp },
];

const RESOURCES: NavItem[] = [
  { href: "/app/reports", label: "Reports", icon: BookOpen },
  { href: "/app/watchlists", label: "Watchlists", icon: Star },
  { href: "/app/saved", label: "Saved", icon: Bookmark },
];

const SYSTEM: NavItem[] = [{ href: "/app/settings", label: "Settings", icon: Settings }];

function NavLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = pathname === item.href || pathname.startsWith(item.href + "/");
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      className={cn(
        "flex items-center gap-2.5 rounded-[var(--radius-lg)] px-3 py-2.5 text-[15px] font-medium transition-all duration-200",
        active
          ? "bg-[var(--color-primary)] text-white shadow-[var(--shadow-btn)]"
          : "text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)] hover:text-[var(--color-foreground)]",
      )}
    >
      <Icon className={cn("size-4 shrink-0", active ? "opacity-100" : "opacity-70")} />
      {item.label}
    </Link>
  );
}

function NavGroup({ title, items, pathname }: { title: string; items: NavItem[]; pathname: string }) {
  return (
    <div className="space-y-1.5">
      <div className="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted-foreground)]">
        {title}
      </div>
      {items.map((item) => (
        <NavLink key={item.href} item={item} pathname={pathname} />
      ))}
    </div>
  );
}

export function AppSidebar({ plan, email }: { plan: string; email: string }) {
  const pathname = usePathname();
  const planLabel = PLAN_LABELS[plan as PlanKey] ?? plan;
  const initial = email?.[0]?.toUpperCase() ?? "?";

  return (
    <aside className="hidden md:flex w-[260px] shrink-0 flex-col border-r border-[var(--color-border)] bg-white sticky top-0 h-dvh shadow-[2px_0_24px_rgba(15,23,42,0.04)]">
      <div className="flex h-[72px] items-center gap-3 border-b border-[var(--color-border)] px-5">
        <Link href="/app/feed" className="flex items-center gap-3 min-w-0 group">
          <div className="flex size-10 items-center justify-center rounded-[var(--radius-btn)] bg-[var(--color-primary)] text-white shadow-[var(--shadow-btn)] group-hover:shadow-[var(--shadow-btn-hover)] transition">
            <Zap className="size-5" />
          </div>
          <div className="min-w-0">
            <span className="text-sm font-bold text-[var(--color-foreground)] block truncate">LifeOS</span>
            <span className="text-[10px] font-medium text-[var(--color-muted-foreground)]">Operations</span>
          </div>
        </Link>
      </div>

      <nav className="flex-1 overflow-y-auto px-4 py-6 space-y-6">
        <NavGroup title="Overview" items={OVERVIEW} pathname={pathname} />
        <NavGroup title="Resources" items={RESOURCES} pathname={pathname} />
        <NavGroup title="System" items={SYSTEM} pathname={pathname} />
      </nav>

      <div className="border-t border-[var(--color-border)] p-4 space-y-3 bg-[var(--color-muted)]/30">
        <div className="rounded-[var(--radius-lg)] bg-white border border-[var(--color-border)] px-3 py-2.5 shadow-sm">
          <div className="text-[11px] font-semibold text-[var(--color-muted-foreground)] uppercase tracking-wide">Plan</div>
          <div className="text-sm font-bold text-[var(--color-foreground)]">{planLabel}</div>
        </div>
        <Link href="/pricing" className="block text-xs font-semibold text-[var(--color-accent)] hover:underline px-1">
          {plan === "trial" ? "Upgrade to Pro →" : "Manage plan →"}
        </Link>

        <div className="flex items-center gap-2 pt-2 border-t border-[var(--color-border)]">
          <div
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[var(--color-accent)] to-[var(--color-ai)] text-sm font-bold text-white"
            title={email}
          >
            {initial}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-[var(--color-foreground)] truncate">{email.split("@")[0]}</p>
            <p className="text-[10px] text-[var(--color-muted-foreground)] truncate">{email}</p>
          </div>
          <SignOutButton />
        </div>
      </div>
    </aside>
  );
}
