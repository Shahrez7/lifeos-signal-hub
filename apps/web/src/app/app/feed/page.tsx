import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/auth/session";
import { SignalCard } from "@/components/SignalCard";
import { getPaginatedSignals, getAnalysesBySignalIds } from "@/lib/signals";
import { attachIntelligence, type Persona } from "@/lib/signal-intelligence";
import {
  getPlanEntitlements,
  getOrCreateProfile,
  checkEntitlement,
  getDailySignalViewCount,
} from "@/lib/entitlements";
import { db } from "@/lib/db/client";
import { userInterests } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { Search } from "lucide-react";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { FilterChips } from "@/components/ui/filter-chips";
import { EmptyState } from "@/components/ui/empty-state";
import { LinkButton } from "@/components/ui/link-button";
import { MetricCard } from "@/components/ui/metric-card";
import { Radio } from "lucide-react";

export const metadata: Metadata = { title: "Signal Feed" };
export const dynamic = "force-dynamic";

const CATEGORIES = ["All", "Infrastructure", "Agents", "OSS", "Enterprise", "LLMs"];

export default async function AppFeedPage({
  searchParams,
}: {
  searchParams: Promise<{ cat?: string; q?: string; page?: string }>;
}) {
  const session = await requireSession();
  const userId = session.user.id;
  const { cat = "All", q, page = "0" } = await searchParams;
  const pageNum = parseInt(page);

  const [entitlements, profile, interests, hasOperatorActions, viewsToday] = await Promise.all([
    getPlanEntitlements(userId),
    getOrCreateProfile(userId),
    db.select().from(userInterests).where(eq(userInterests.userId, userId)),
    checkEntitlement(userId, "hasOperatorActions"),
    getDailySignalViewCount(userId),
  ]);

  const delayHours = entitlements?.delayedHours ?? 0;
  const dailyLimit = entitlements?.signalsPerDay ?? null;
  const limit = 50;
  const interestCategories = interests.filter((i) => i.kind === "category").map((i) => i.value);
  const interestKeywords = interests.filter((i) => i.kind === "keyword").map((i) => i.value);

  const { signals: rawSignals, total } = await getPaginatedSignals({
    limit,
    offset: pageNum * limit,
    category: cat,
    searchQ: q,
    hoursDelay: delayHours,
    interestCategories: interestCategories.length > 0 ? interestCategories : undefined,
    interestKeywords: interestKeywords.length > 0 ? interestKeywords : undefined,
  });

  const analysisMap = await getAnalysesBySignalIds(rawSignals.map((s) => s.id)).catch(() => new Map());
  const persona = (profile.persona as Persona) ?? "founder";
  const signals = attachIntelligence(rawSignals, analysisMap, persona);

  const personaLabel =
    profile.persona === "founder" ? "Founder" : profile.persona === "agency" ? "Agency" : "Investor";

  const feedHref = (c: string) => {
    const params = new URLSearchParams();
    if (c !== "All") params.set("cat", c);
    if (q) params.set("q", q);
    const qs = params.toString();
    return qs ? `/app/feed?${qs}` : "/app/feed";
  };

  return (
    <PageContainer>
      <PageHeader
        title="Signal Intelligence"
        description={`${personaLabel} operator view · ${total.toLocaleString()} signals${delayHours > 0 ? ` · ${delayHours}h delay` : " · real-time"}${interestCategories.length > 0 ? ` · tuned for ${interestCategories.join(", ")}` : ""}`}
        badge={
          delayHours > 0
            ? { label: "Delayed feed", variant: "warning" }
            : { label: "Live feed", variant: "success" }
        }
        actions={
          <>
            <LinkButton href="/app/trends" variant="secondary">
              View trends
            </LinkButton>
            <LinkButton href="/app/settings/interests">Edit filters</LinkButton>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Signals today"
          value={dailyLimit !== null ? `${viewsToday} / ${dailyLimit}` : viewsToday}
          accent="blue"
        />
        <MetricCard label="Feed latency" value={delayHours > 0 ? `${delayHours}h` : "Real-time"} accent="green" />
        <MetricCard label="On this page" value={signals.length} hint={`Page ${pageNum + 1}`} accent="purple" />
        <MetricCard label="Total archive" value={total.toLocaleString()} accent="blue" />
      </div>

      <Card className="mb-6">
        <CardContent className="flex flex-col gap-4 py-4 md:flex-row md:items-center">
          <form className="relative flex-1" action="/app/feed" method="get">
            {cat !== "All" && <input type="hidden" name="cat" value={cat} />}
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--color-muted-foreground)]" />
            <input
              name="q"
              defaultValue={q}
              placeholder="Search signals…"
              className="h-10 w-full rounded-[var(--radius-md)] border-0 bg-[var(--color-muted)] pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]/25"
            />
          </form>
          <FilterChips items={CATEGORIES} active={cat} buildHref={feedHref} />
        </CardContent>
      </Card>

      {signals.length > 0 && signals[0] && (signals[0].score ?? 0) >= 70 && (
        <section className="mb-8 space-y-3">
          <h2 className="text-sm font-semibold text-[var(--color-foreground)]">Highlighted</h2>
          <SignalCard
            signal={signals[0]}
            gated={!hasOperatorActions}
            whyItMatters={signals[0].whyItMatters}
            operatorAction={signals[0].operatorAction}
            featured
          />
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[var(--color-muted-foreground)]">All signals</h2>
        <div className="space-y-3">
          {signals.slice((signals[0]?.score ?? 0) >= 70 ? 1 : 0).map((s) => (
            <SignalCard
              key={s.id}
              signal={s}
              gated={!hasOperatorActions}
              whyItMatters={s.whyItMatters}
              operatorAction={s.operatorAction}
            />
          ))}
        </div>

        {signals.length === 0 && (
          <EmptyState
            icon={<Radio className="size-10" />}
            title="No signals match"
            description="Try another category or search term, or adjust your interests in settings."
            action={<LinkButton href="/app/settings/interests" variant="secondary">Edit interests</LinkButton>}
          />
        )}
      </section>

      {total > limit && (
        <div className="mt-8 flex items-center justify-between text-sm text-[var(--color-muted-foreground)]">
          <span>
            Page {pageNum + 1} of {Math.ceil(total / limit)}
          </span>
          <div className="flex gap-2">
            {pageNum > 0 && (
              <LinkButton
                href={`/app/feed?cat=${cat}&page=${pageNum - 1}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
                variant="secondary"
              >
                Previous
              </LinkButton>
            )}
            {(pageNum + 1) * limit < total && (
              <LinkButton
                href={`/app/feed?cat=${cat}&page=${pageNum + 1}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
                variant="secondary"
              >
                Next
              </LinkButton>
            )}
          </div>
        </div>
      )}

      {dailyLimit !== null && viewsToday >= dailyLimit && (
        <Card className="mt-6 border-[var(--color-warning)]/30 bg-[var(--color-warning-muted)]">
          <CardContent className="py-4 text-sm">
            <span className="font-medium text-[var(--color-warning)]">Daily limit reached</span>
            <span className="text-[var(--color-muted-foreground)] ml-2">
              {viewsToday}/{dailyLimit} views today.{" "}
            </span>
            <Link href="/pricing" className="font-medium text-[var(--color-accent)] hover:underline">
              Upgrade for unlimited →
            </Link>
          </CardContent>
        </Card>
      )}
    </PageContainer>
  );
}
