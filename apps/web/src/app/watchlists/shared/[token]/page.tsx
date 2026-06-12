import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db/client";
import { watchlists } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";
import { getWatchlistSignals } from "@/lib/signals";
import { SignalCard } from "@/components/SignalCard";
import { Lock, Zap } from "lucide-react";
import { PageContainer } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { LinkButton } from "@/components/ui/link-button";

export const dynamic = "force-dynamic";

export default async function SharedWatchlistPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;

  const watchlist = await db.query.watchlists.findFirst({
    where: and(eq(watchlists.shareToken, token), eq(watchlists.isShared, true)),
  });

  if (!watchlist) notFound();

  const signals = await getWatchlistSignals(watchlist.id);

  return (
    <div className="min-h-dvh bg-[var(--color-background)]">
      <header className="border-b border-[var(--color-border)] bg-[var(--color-card)]/95 backdrop-blur-sm">
        <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <div className="flex size-8 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-primary)] text-[var(--color-primary-foreground)]">
              <Zap className="size-4" />
            </div>
            <span className="text-sm font-semibold text-[var(--color-foreground)]">LifeOS Signals</span>
          </Link>
          <LinkButton href="/sign-up" variant="primary" className="h-9 px-4 text-xs">
            Start free trial
          </LinkButton>
        </div>
      </header>

      <PageContainer className="max-w-3xl py-10">
        <header className="mb-8">
          <p className="text-xs font-medium text-[var(--color-accent)] mb-1">Shared watchlist</p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--color-foreground)]">{watchlist.name}</h1>
          <p className="text-sm text-[var(--color-muted-foreground)] mt-2">
            {signals.length} signal{signals.length !== 1 ? "s" : ""} · read-only
          </p>
        </header>

        <Card className="mb-8 border-[var(--color-accent)]/20 bg-[var(--color-accent-muted)]">
          <CardContent className="pt-5 flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-[var(--color-foreground)]">
              Save this watchlist to your account to track new signals automatically.
            </p>
            <LinkButton href="/sign-up" variant="primary" className="h-9 px-4 text-xs shrink-0">
              Sign up free
            </LinkButton>
          </CardContent>
        </Card>

        <div className="grid gap-4 mb-10">
          {signals.map((s) => (
            <SignalCard key={s.id} signal={s} linkable={false} gated />
          ))}
          {signals.length === 0 && (
            <EmptyState title="Empty watchlist" description="This watchlist has no signals yet." />
          )}
        </div>

        <Card className="text-center">
          <CardContent className="py-10 space-y-3">
            <Lock className="size-6 mx-auto text-[var(--color-accent)]/50" />
            <p className="text-sm text-[var(--color-foreground)]">
              Sign up to see operator actions and create your own watchlists
            </p>
            <LinkButton href="/sign-up">Start 3-day free trial</LinkButton>
          </CardContent>
        </Card>
      </PageContainer>
    </div>
  );
}
