import type { Metadata } from "next";
import { Fragment } from "react";
import { Navbar } from "@/components/Navbar";
import { SignalCard } from "@/components/SignalCard";
import { PublicFeedUpgradeCard } from "@/components/PublicFeedUpgradeCard";
import { TrendingClustersSidebar } from "@/components/TrendingClustersSidebar";
import { getPublicSignals, getAnalysesBySignalIds, getTrendingClusters, getActiveSourceCount } from "@/lib/signals";
import { attachIntelligence, type Persona } from "@/lib/signal-intelligence";
import { getServerSession } from "@/lib/auth/session";
import { checkEntitlement, getOrCreateProfile } from "@/lib/entitlements";
import { PageContainer } from "@/components/ui/page-header";
import { FilterChips } from "@/components/ui/filter-chips";
import { EmptyState } from "@/components/ui/empty-state";
import { LinkButton } from "@/components/ui/link-button";
import { SiteFooter } from "@/components/marketing/SiteFooter";

export const metadata: Metadata = { title: "Live Signal Feed" };
export const dynamic = "force-dynamic";

const CATEGORIES = ["All", "Infrastructure", "Agents", "OSS", "Enterprise", "LLMs"];
const SORT_OPTIONS = ["Latest", "Top confidence"] as const;
const UPGRADE_AFTER_INDEX = 4;

export default async function FeedPage({
  searchParams,
}: {
  searchParams: Promise<{ cat?: string; sort?: string }>;
}) {
  const { cat = "All", sort = "latest" } = await searchParams;
  const sortMode = sort === "top" ? "top" : "latest";
  const session = await getServerSession();
  const userId = session?.user?.id;

  const [rawSignals, trendingClusters, hasOperatorActions, profile, sourceCount] = await Promise.all([
    getPublicSignals(50, sortMode).catch(() => []),
    getTrendingClusters(6).catch(() => []),
    userId ? checkEntitlement(userId, "hasOperatorActions") : Promise.resolve(false),
    userId ? getOrCreateProfile(userId) : Promise.resolve(null),
    getActiveSourceCount().catch(() => 0),
  ]);

  const filtered = cat === "All" ? rawSignals : rawSignals.filter((s) => s.category === cat);
  const analysisMap = await getAnalysesBySignalIds(filtered.map((s) => s.id)).catch(() => new Map());
  const persona = (profile?.persona as Persona) ?? "founder";
  const signals = attachIntelligence(filtered, analysisMap, persona);
  const signedIn = Boolean(userId);

  return (
    <div className="min-h-dvh bg-[var(--color-background)]">
      <Navbar />

      <div className="sticky top-14 z-40 border-b border-[var(--color-border)] bg-[var(--color-card)]/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 md:px-6 py-2.5 flex items-center justify-between gap-4">
          <span className="text-sm text-[var(--color-muted-foreground)]">
            {hasOperatorActions
              ? "Signed in — operator actions unlocked"
              : "Operator actions and full implications unlock with Pro"}
          </span>
          {signedIn && (
            <LinkButton href="/app/feed" variant="primary" className="h-9 px-4 text-xs shrink-0">
              Open your feed
            </LinkButton>
          )}
        </div>
      </div>

      <PageContainer className="max-w-7xl py-10">
        <header className="mb-8">
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--color-foreground)]">AI signal intelligence</h1>
          <p className="text-sm text-[var(--color-muted-foreground)] mt-2">
            {filtered.length} signals · updated hourly
            {sourceCount > 0 ? ` from ${sourceCount} sources` : ""}
          </p>
        </header>

        <FilterChips
          items={[...SORT_OPTIONS]}
          active={sortMode === "top" ? "Top confidence" : "Latest"}
          buildHref={(label) => {
            const mode = label === "Top confidence" ? "top" : "latest";
            const params = new URLSearchParams();
            if (cat !== "All") params.set("cat", cat);
            if (mode !== "latest") params.set("sort", mode);
            return params.size > 0 ? `/feed?${params.toString()}` : "/feed";
          }}
          className="mb-4"
        />

        <FilterChips
          items={CATEGORIES}
          active={cat}
          buildHref={(c) => {
            const params = new URLSearchParams();
            if (c !== "All") params.set("cat", c);
            if (sortMode !== "latest") params.set("sort", sortMode);
            return params.size > 0 ? `/feed?${params.toString()}` : "/feed";
          }}
          className="mb-8"
        />

        <div className="flex gap-8 items-start">
          <div className="flex-1 min-w-0 grid gap-4">
            {signals.map((s, i) => (
              <Fragment key={s.id}>
                <SignalCard
                  signal={s}
                  gated={!hasOperatorActions}
                  whyItMatters={s.whyItMatters}
                  operatorAction={s.operatorAction}
                  linkable={signedIn}
                />
                {i === UPGRADE_AFTER_INDEX && !hasOperatorActions && <PublicFeedUpgradeCard inline />}
              </Fragment>
            ))}
            {signals.length === 0 && (
              <EmptyState title="No signals" description="No signals found for this category." />
            )}
          </div>

          <TrendingClustersSidebar clusters={trendingClusters} />
        </div>

        {!hasOperatorActions && (
          <div className="mt-12">
            <PublicFeedUpgradeCard />
          </div>
        )}
      </PageContainer>
      <SiteFooter />
    </div>
  );
}
