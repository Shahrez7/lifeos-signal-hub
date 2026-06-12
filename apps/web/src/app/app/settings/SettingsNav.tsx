"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Lock } from "lucide-react";
import { cn } from "@/lib/cn";

const TABS = [
  { href: "/app/settings/profile", label: "Profile" },
  { href: "/app/settings/interests", label: "Interests" },
  { href: "/app/settings/newsletter", label: "Newsletter" },
  { href: "/app/settings/billing", label: "Billing & plan" },
  { href: "/app/settings/api", label: "API access" },
];

export function SettingsNav({ hasApiAccess }: { hasApiAccess: boolean }) {
  const pathname = usePathname();

  return (
    <aside className="flex flex-row flex-wrap gap-1 lg:flex-col lg:w-52 shrink-0 border-b lg:border-b-0 lg:border-r border-[var(--color-border)] pb-4 lg:pb-0 lg:pr-6">
      {TABS.map((tab) => {
        const active = pathname === tab.href || pathname.startsWith(tab.href + "/");
        const locked = tab.href === "/app/settings/api" && !hasApiAccess;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              "flex items-center gap-2 rounded-[var(--radius-md)] px-3 py-2 text-sm transition duration-150",
              active
                ? "bg-[var(--color-accent-muted)] font-medium text-[var(--color-accent)]"
                : "text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)] hover:text-[var(--color-foreground)]",
            )}
          >
            {tab.label}
            {locked && <Lock className="size-3 ml-auto opacity-50" />}
          </Link>
        );
      })}
    </aside>
  );
}
