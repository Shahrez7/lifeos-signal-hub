import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { watchlists } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { getWatchlistSignals } from "@/lib/signals";
import { ArrowLeft } from "lucide-react";
import { WatchlistDetail } from "./WatchlistDetail";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const wl = await db.query.watchlists.findFirst({ where: eq(watchlists.id, id) });
  return { title: wl?.name ?? "Watchlist" };
}

export default async function WatchlistDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireSession();
  const userId = session.user.id;

  const watchlist = await db.query.watchlists.findFirst({ where: eq(watchlists.id, id) });

  if (!watchlist || watchlist.userId !== userId) notFound();

  const signals = await getWatchlistSignals(id);

  return (
    <div className="p-4 md:p-6 space-y-4">
      <Link href="/app/watchlists" className="flex items-center gap-2 font-mono text-xs text-[var(--color-muted-foreground)] hover:text-[var(--color-primary)] transition w-fit">
        <ArrowLeft className="size-3" /> All watchlists
      </Link>

      <div className="flex items-center justify-between gap-4">
        <div>
          <div className="font-mono text-xs text-[var(--color-primary)] text-glow-cyan tracking-widest">// WATCHLIST</div>
          <h1 className="font-bold text-3xl mt-1 text-[var(--color-foreground)]">{watchlist.name}</h1>
          <p className="font-mono text-sm text-[var(--color-muted-foreground)] mt-1">
            &gt; {signals.length} signal{signals.length !== 1 ? "s" : ""}
            {watchlist.isShared && watchlist.shareToken && (
              <span className="ml-3 text-[var(--color-accent)]">· shared</span>
            )}
          </p>
        </div>
      </div>

      <WatchlistDetail watchlistId={id} initialSignals={signals} shareToken={watchlist.shareToken} isShared={watchlist.isShared} />
    </div>
  );
}
