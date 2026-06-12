import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { ScoreBar } from "@/components/ScoreBar";
import { SignalCard } from "@/components/SignalCard";
import { SignalDetailActions } from "@/components/SignalDetailActions";
import { SignalViewTracker } from "@/components/SignalViewTracker";
import {
  getSignalDetail,
  getRelatedSignals,
  getSignalTimeline,
  getSignalCluster,
  getOpportunityForSignal,
  getSavedSignalIds,
} from "@/lib/signals";
import { checkEntitlement, getOrCreateProfile, accessSignalView } from "@/lib/entitlements";
import { pickIntelligence, PERSONA_LABELS, type Persona } from "@/lib/signal-intelligence";
import { db } from "@/lib/db/client";
import { watchlists } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { Lock, ArrowLeft, ExternalLink, TrendingUp, Lightbulb } from "lucide-react";
import { PageContainer } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { LinkButton } from "@/components/ui/link-button";
import { cn } from "@/lib/cn";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const signal = await getSignalDetail(id).catch(() => null);
  return { title: signal?.title ?? "Signal" };
}

const DIMENSION_LABELS: Record<string, string> = {
  strategic: "Strategic implications",
  opportunity: "Operator actions",
  risk: "Risk factors",
  long_term: "Second-order effects",
  infrastructure: "Infrastructure impact",
  enterprise: "Enterprise impact",
  ecosystem: "Ecosystem dynamics",
};

const GATED_DIMENSIONS = new Set(["opportunity", "strategic", "long_term", "risk"]);

const MOMENTUM_VARIANT: Record<string, "success" | "default" | "warning"> = {
  rising: "success",
  stable: "default",
  fading: "warning",
};

function SectionCard({
  title,
  badge,
  children,
  locked,
}: {
  title: string;
  badge?: string;
  children: React.ReactNode;
  locked?: boolean;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center gap-2">
          <CardTitle className="text-base">{title}</CardTitle>
          {badge && <StatusBadge variant="info">{badge}</StatusBadge>}
        </div>
      </CardHeader>
      <CardContent className={cn("pt-0", locked && "relative")}>
        {children}
      </CardContent>
    </Card>
  );
}

function LockedOverlay({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative">
      <div className="blur-locked select-none text-sm text-[var(--color-muted-foreground)] leading-relaxed">{children}</div>
      <div className="absolute inset-0 flex items-center justify-center bg-[var(--color-card)]/60 rounded-[var(--radius-md)]">
        <LinkButton href="/pricing" variant="secondary" className="h-9 px-4 text-xs">
          <Lock className="size-3.5" />
          Unlock with Pro
        </LinkButton>
      </div>
    </div>
  );
}

export default async function SignalDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireSession();
  const userId = session.user.id;

  const [signal, hasOperatorActions, profile, viewAccess, hasOpportunityScores] = await Promise.all([
    getSignalDetail(id),
    checkEntitlement(userId, "hasOperatorActions"),
    getOrCreateProfile(userId),
    accessSignalView(userId, id),
    checkEntitlement(userId, "hasOpportunityScores"),
  ]);

  if (!signal) notFound();

  if (!viewAccess.allowed) {
    return (
      <PageContainer className="max-w-3xl">
        <Link
          href="/app/feed"
          className="inline-flex items-center gap-2 text-sm text-[var(--color-muted-foreground)] hover:text-[var(--color-accent)] transition mb-6"
        >
          <ArrowLeft className="size-4" />
          Back to feed
        </Link>
        <Card className="text-center">
          <CardContent className="py-12 space-y-4">
            <StatusBadge variant="warning">Daily limit reached</StatusBadge>
            <h1 className="text-xl font-semibold text-[var(--color-foreground)]">Signal view limit exceeded</h1>
            <p className="text-sm text-[var(--color-muted-foreground)]">
              You&apos;ve viewed {viewAccess.viewsToday}/{viewAccess.limit} signals today on your current plan.
            </p>
            <LinkButton href="/pricing">Upgrade for unlimited views</LinkButton>
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  const [cluster, related, timeline, opportunity, savedIds, userWatchlists] = await Promise.all([
    getSignalCluster(id),
    getRelatedSignals(id, 6),
    getSignalTimeline(id, 8),
    hasOpportunityScores ? getOpportunityForSignal(id) : Promise.resolve(null),
    getSavedSignalIds(userId),
    db.select({ id: watchlists.id, name: watchlists.name }).from(watchlists).where(eq(watchlists.userId, userId)),
  ]);

  const persona = (profile.persona as Persona) ?? "founder";
  const { whyItMatters, operatorAction } = pickIntelligence(signal.analyses, persona);
  const isSaved = savedIds.has(id);

  const publicAnalyses = signal.analyses.filter((a) => !GATED_DIMENSIONS.has(a.dimension));
  const gatedAnalyses = signal.analyses.filter((a) => GATED_DIMENSIONS.has(a.dimension));

  return (
    <PageContainer className="max-w-3xl">
      <SignalViewTracker signalId={id} />

      <Link
        href="/app/feed"
        className="inline-flex items-center gap-2 text-sm text-[var(--color-muted-foreground)] hover:text-[var(--color-accent)] transition mb-6"
      >
        <ArrowLeft className="size-4" />
        Back to feed
      </Link>

      <Card className="mb-6">
        <CardContent className="pt-6 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge variant="info">{signal.category}</StatusBadge>
            <span className="text-xs text-[var(--color-muted-foreground)]">{signal.source}</span>
            <span className="text-xs text-[var(--color-muted-foreground)]">{signal.date}</span>
          </div>
          <h1 className="text-2xl font-semibold text-[var(--color-foreground)] leading-tight tracking-tight">
            {signal.title}
          </h1>
          <div className="flex flex-wrap items-center gap-4">
            <ScoreBar score={signal.score} />
            {signal.url && (
              <a
                href={signal.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-accent)] hover:underline"
              >
                <ExternalLink className="size-3.5" />
                Source
              </a>
            )}
          </div>
          <SignalDetailActions signalId={id} initialSaved={isSaved} watchlists={userWatchlists} />
        </CardContent>
      </Card>

      {cluster && (
        <Link href={`/app/trends?tab=themes&cluster=${cluster.id}`} className="block mb-5">
          <Card className="transition hover:border-[var(--color-accent)]/40 hover:shadow-[var(--shadow-sm)]">
            <CardContent className="pt-5">
              <div className="flex items-center gap-2 mb-2">
                <TrendingUp className="size-4 text-[var(--color-accent)]" />
                <span className="text-xs font-medium text-[var(--color-muted-foreground)]">Trend cluster</span>
                <StatusBadge variant={MOMENTUM_VARIANT[cluster.momentum] ?? "default"}>
                  {cluster.momentum}
                </StatusBadge>
              </div>
              <p className="font-medium text-[var(--color-foreground)]">{cluster.label}</p>
              {cluster.description && (
                <p className="text-sm text-[var(--color-muted-foreground)] mt-1 line-clamp-2">{cluster.description}</p>
              )}
              <p className="text-xs text-[var(--color-muted-foreground)] mt-2">
                {cluster.velocityPct > 0 ? "+" : ""}
                {cluster.velocityPct}% · {cluster.signalCount} signals
              </p>
            </CardContent>
          </Card>
        </Link>
      )}

      {opportunity && (
        <Card className="mb-5 border-[var(--color-accent)]/20 bg-[var(--color-accent-muted)]">
          <CardContent className="pt-5 flex gap-3">
            <Lightbulb className="size-5 text-[var(--color-accent)] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-medium text-[var(--color-accent)] mb-1">Opportunity brief</p>
              <p className="font-medium text-[var(--color-foreground)]">{opportunity.title}</p>
              {opportunity.technology && (
                <p className="text-sm text-[var(--color-muted-foreground)] mt-1">{opportunity.technology}</p>
              )}
              {opportunity.score != null && (
                <p className="text-xs text-[var(--color-muted-foreground)] mt-1">Score {opportunity.score}</p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="space-y-5">
        {signal.summary && (
          <SectionCard title="Executive summary">
            <p className="text-sm text-[var(--color-foreground)] leading-relaxed">{signal.summary}</p>
          </SectionCard>
        )}

        {whyItMatters && (
          <SectionCard title="Why it matters">
            <p className="text-sm text-[var(--color-foreground)] leading-relaxed whitespace-pre-wrap">{whyItMatters}</p>
          </SectionCard>
        )}

        <SectionCard title={`Operator action — ${PERSONA_LABELS[persona]}`} badge="Pro">
          {hasOperatorActions ? (
            <p className="text-sm text-[var(--color-foreground)] leading-relaxed whitespace-pre-wrap">
              {operatorAction ?? "Analysis pending — run the synthesis pipeline from the internal dashboard."}
            </p>
          ) : (
            <LockedOverlay>
              {operatorAction ??
                "Operator action content is available for Pro subscribers. Upgrade to access persona-specific recommendations."}
            </LockedOverlay>
          )}
        </SectionCard>

        {publicAnalyses.map((a) => (
          <SectionCard key={a.dimension} title={DIMENSION_LABELS[a.dimension] ?? a.dimension}>
            <p className="text-sm text-[var(--color-foreground)] leading-relaxed whitespace-pre-wrap">{a.body}</p>
          </SectionCard>
        ))}

        {gatedAnalyses.map((a) => (
          <SectionCard
            key={a.dimension}
            title={DIMENSION_LABELS[a.dimension] ?? a.dimension}
            badge="Pro"
            locked={!hasOperatorActions}
          >
            {hasOperatorActions ? (
              <p className="text-sm text-[var(--color-foreground)] leading-relaxed whitespace-pre-wrap">{a.body}</p>
            ) : (
              <LockedOverlay>
                {a.body ||
                  "Operator action content is available for Pro subscribers. Upgrade to access persona-specific recommendations."}
              </LockedOverlay>
            )}
          </SectionCard>
        ))}

        {signal.analyses.length === 0 && (
          <Card>
            <CardContent className="py-8 text-sm text-[var(--color-muted-foreground)] text-center">
              Analysis not yet generated for this signal. Run the synthesis pipeline from the internal dashboard.
            </CardContent>
          </Card>
        )}
      </div>

      {related.length > 0 && (
        <section className="mt-10 space-y-4">
          <h2 className="text-sm font-semibold text-[var(--color-foreground)]">Related signals ({related.length})</h2>
          <div className="space-y-3">
            {related.map((s) => (
              <SignalCard key={s.id} signal={s} gated={!hasOperatorActions} />
            ))}
          </div>
        </section>
      )}

      {timeline.length > 0 && (
        <section className="mt-10 space-y-4">
          <h2 className="text-sm font-semibold text-[var(--color-foreground)]">Timeline — same source (30 days)</h2>
          <Card>
            <div className="divide-y divide-[var(--color-border)]">
              {timeline.map((s) => (
                <Link
                  key={s.id}
                  href={`/app/signals/${s.id}`}
                  className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-[var(--color-muted)]/50 transition first:rounded-t-[var(--radius-lg)] last:rounded-b-[var(--radius-lg)]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--color-foreground)] truncate">{s.title}</p>
                    <p className="text-xs text-[var(--color-muted-foreground)] mt-0.5">
                      {s.source} · {s.date}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-[var(--color-accent)] shrink-0">{s.score}</span>
                </Link>
              ))}
            </div>
          </Card>
        </section>
      )}
    </PageContainer>
  );
}
