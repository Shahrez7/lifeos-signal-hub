"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Zap, LogOut } from "lucide-react";
import { authClient } from "@/lib/auth/auth.client";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { cn } from "@/lib/cn";

const NAV = [
  { href: "/feed", label: "Live Feed" },
  { href: "/pricing", label: "Pricing" },
];

export function NavbarAuth() {
  const pathname = usePathname();
  const { data: session, isPending } = authClient.useSession();

  async function signOut() {
    await authClient.signOut({
      fetchOptions: { onSuccess: () => { window.location.href = "/"; } },
    });
  }

  function isActive(href: string) {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(href + "/");
  }

  return (
    <header className="sticky top-0 z-50 border-b border-[var(--color-border)] bg-white/90 backdrop-blur-md shadow-[0_1px_0_rgba(15,23,42,0.04)]">
      <div className="mx-auto flex h-[72px] max-w-7xl w-full min-w-0 items-center justify-between gap-3 sm:gap-6 md:gap-8 px-4 sm:px-6">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-3 shrink-0 group">
          <div className="flex size-10 items-center justify-center rounded-[var(--radius-btn)] bg-[var(--color-primary)] text-white shadow-[var(--shadow-btn)] group-hover:shadow-[var(--shadow-btn-hover)] transition">
            <Zap className="size-5" />
          </div>
          <div className="hidden sm:block">
            <span className="text-base font-bold text-[var(--color-foreground)] tracking-tight">LifeOS</span>
            <span className="block text-[11px] font-medium text-[var(--color-muted-foreground)] -mt-0.5">
              Signals Intelligence
            </span>
          </div>
        </Link>

        {/* Center nav */}
        <nav className="hidden md:flex items-center gap-1">
          {NAV.filter((n, i, arr) => arr.findIndex((x) => x.label === n.label) === i).map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.label}
                href={item.href}
                className={cn(
                  "relative px-4 py-2 text-[15px] font-medium transition duration-200 rounded-lg",
                  active
                    ? "text-[var(--color-foreground)] bg-[var(--color-muted)]"
                    : "text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] hover:bg-[var(--color-muted)]/60",
                )}
              >
                {item.label}
                {active && (
                  <span className="absolute bottom-0 left-4 right-4 h-0.5 bg-[var(--color-accent)] rounded-full" />
                )}
              </Link>
            );
          })}
          {session && (
            <Link
              href="/app/feed"
              className={cn(
                "relative px-4 py-2 text-[15px] font-medium transition duration-200 rounded-lg",
                pathname.startsWith("/app")
                  ? "text-[var(--color-foreground)] bg-[var(--color-muted)]"
                  : "text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]",
              )}
            >
              Dashboard
            </Link>
          )}
        </nav>

        {/* Right CTA */}
        <div className="flex items-center gap-3 shrink-0">
          {isPending ? null : session ? (
            <>
              <LinkButton href="/app/feed" variant="secondary" className="hidden sm:inline-flex h-10 text-sm">
                Dashboard
              </LinkButton>
              <Button type="button" variant="ghost" className="size-10 px-2" onClick={signOut} title="Sign out">
                <LogOut className="size-4" />
              </Button>
            </>
          ) : (
            <>
              <Link
                href="/sign-in"
                className="hidden sm:inline-flex h-10 items-center px-4 text-[15px] font-medium text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] transition"
              >
                Sign in
              </Link>
              <LinkButton href="/sign-up" size="default" className="text-sm sm:text-[15px] px-3 sm:px-5 whitespace-nowrap">
                <span className="hidden sm:inline">Start Free Trial</span>
                <span className="sm:hidden">Try free</span>
              </LinkButton>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
