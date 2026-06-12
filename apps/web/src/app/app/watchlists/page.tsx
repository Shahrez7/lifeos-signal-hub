import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { watchlists, watchlistItems } from "@/lib/db/schema";
import { eq, desc, count } from "drizzle-orm";
import { getWatchlistQuota } from "@/lib/entitlements";
import { Star, Share2, ArrowRight } from "lucide-react";
import { CreateWatchlistForm } from "./CreateWatchlistForm";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { LinkButton } from "@/components/ui/link-button";

export const metadata: Metadata = { title: "Watchlists" };
export const dynamic = "force-dynamic";

export default async function WatchlistsPage() {
  const session = await requireSession();
  const userId = session.user.id;
  const quota = await getWatchlistQuota(userId);

  const rows = await db
    .select({
      id: watchlists.id,
      name: watchlists.name,
      isShared: watchlists.isShared,
      shareToken: watchlists.shareToken,
      createdAt: watchlists.createdAt,
      signalCount: count(watchlistItems.signalId),
    })
    .from(watchlists)
    .leftJoin(watchlistItems, eq(watchlistItems.watchlistId, watchlists.id))
    .where(eq(watchlists.userId, userId))
    .groupBy(watchlists.id)
    .orderBy(desc(watchlists.createdAt));

  const maxWatchlists = quota.max;
  const atLimit = !quota.allowed;

  return (
    <PageContainer>
      <PageHeader
        title="Watchlists"
        description={`${rows.length} monitoring workspace${rows.length !== 1 ? "s" : ""}${maxWatchlists !== null ? ` · ${rows.length}/${maxWatchlists} used` : ""}`}
        actions={
          !atLimit ? undefined : (
            <LinkButton href="/pricing" variant="secondary">
              Upgrade
            </LinkButton>
          )
        }
      />

      {atLimit ? (
        <Card className="mb-6 border-[var(--color-warning)]/30 bg-[var(--color-warning-muted)]">
          <CardContent className="py-4 text-sm">
            <span className="font-medium text-[var(--color-warning)]">Starter limit</span>
            <span className="text-[var(--color-muted-foreground)] ml-2">
              — {maxWatchlists} watchlist max.{" "}
            </span>
            <Link href="/pricing" className="font-medium text-[var(--color-accent)] hover:underline">
              Upgrade for unlimited →
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="mb-8">
          <CreateWatchlistForm />
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {rows.map((wl) => (
          <Link key={wl.id} href={`/app/watchlists/${wl.id}`}>
            <Card className="group h-full">
              <CardContent className="py-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Star className="size-4 text-[var(--color-accent)] shrink-0" />
                    <span className="font-semibold text-[var(--color-foreground)] group-hover:text-[var(--color-accent)] transition truncate">
                      {wl.name}
                    </span>
                  </div>
                  {wl.isShared && <Share2 className="size-3.5 text-[var(--color-muted-foreground)] shrink-0" />}
                </div>
                <div className="mt-4 flex items-center justify-between text-xs text-[var(--color-muted-foreground)]">
                  <span>
                    {Number(wl.signalCount)} signal{Number(wl.signalCount) !== 1 ? "s" : ""}
                    {wl.createdAt &&
                      ` · ${new Date(wl.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`}
                  </span>
                  <ArrowRight className="size-4 opacity-0 group-hover:opacity-100 transition text-[var(--color-accent)]" />
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      {rows.length === 0 && (
        <EmptyState
          icon={<Star className="size-10" />}
          title="No watchlists yet"
          description="Create a watchlist to track signals and themes that matter to your workflow."
        />
      )}
    </PageContainer>
  );
}
