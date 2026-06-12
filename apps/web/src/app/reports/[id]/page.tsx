import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { getPublishedReport, getReportRelatedSignals, reportTeaser } from "@/lib/content";
import { getServerSession } from "@/lib/auth/session";
import { getUserPlan } from "@/lib/entitlements";
import { ArrowLeft, Lock, ExternalLink } from "lucide-react";
import { PageContainer } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { LinkButton } from "@/components/ui/link-button";

export const revalidate = 300;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const item = await getPublishedReport(id);
  if (!item) return { title: "Report" };
  return {
    title: item.title,
    description: reportTeaser(item.bodyMd, item.bodyHtml, 160),
  };
}

export default async function PublicReportDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const item = await getPublishedReport(id);
  if (!item) notFound();

  const session = await getServerSession();
  const plan = session?.user ? await getUserPlan(session.user.id) : null;
  const canReadFull = plan && plan !== "starter";

  const relatedSignals = await getReportRelatedSignals(item.weekIso);
  const typeLabel = item.type.replace("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <div className="min-h-dvh bg-[var(--color-background)]">
      <Navbar />

      <PageContainer className="max-w-3xl py-12">
        <Link
          href="/reports"
          className="inline-flex items-center gap-2 text-sm text-[var(--color-muted-foreground)] hover:text-[var(--color-accent)] transition mb-6"
        >
          <ArrowLeft className="size-4" />
          All reports
        </Link>

        <Card className="mb-6">
          <CardContent className="pt-6 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge>{typeLabel}</StatusBadge>
              {item.weekIso && <span className="text-xs text-[var(--color-muted-foreground)]">W{item.weekIso}</span>}
              {item.publishedAt && (
                <span className="text-xs text-[var(--color-muted-foreground)]">
                  {new Date(item.publishedAt).toLocaleDateString("en-US", {
                    month: "long",
                    day: "numeric",
                    year: "numeric",
                  })}
                </span>
              )}
            </div>
            <h1 className="text-2xl font-semibold text-[var(--color-foreground)] leading-tight tracking-tight">
              {item.title}
            </h1>
          </CardContent>
        </Card>

        {canReadFull ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Full edition</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              {item.bodyHtml ? (
                <div
                  className="prose prose-sm max-w-none text-[var(--color-foreground)]"
                  dangerouslySetInnerHTML={{ __html: item.bodyHtml }}
                />
              ) : item.bodyMd ? (
                <pre className="whitespace-pre-wrap font-sans text-sm text-[var(--color-foreground)] leading-relaxed">
                  {item.bodyMd}
                </pre>
              ) : (
                <p className="text-sm text-[var(--color-muted-foreground)]">Content not available.</p>
              )}
            </CardContent>
          </Card>
        ) : (
          <>
            <Card className="mb-5">
              <CardHeader>
                <CardTitle className="text-base">Preview</CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <p className="text-sm text-[var(--color-foreground)] leading-relaxed whitespace-pre-wrap">
                  {reportTeaser(item.bodyMd, item.bodyHtml)}
                </p>
              </CardContent>
            </Card>
            <Card className="text-center border-[var(--color-accent)]/20 bg-[var(--color-accent-muted)]">
              <CardContent className="py-10 space-y-3">
                <Lock className="size-8 mx-auto text-[var(--color-accent)]/60" />
                <p className="text-sm font-medium text-[var(--color-foreground)]">Full briefing available on Pro</p>
                <LinkButton href={session?.user ? "/pricing" : "/sign-up"}>
                  {session?.user ? "Upgrade to Pro" : "Start free trial"}
                </LinkButton>
              </CardContent>
            </Card>
          </>
        )}

        {relatedSignals.length > 0 && (
          <Card className="mt-8">
            <CardHeader>
              <CardTitle className="text-base">Signals in this edition ({relatedSignals.length})</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <ul className="space-y-2">
                {relatedSignals.map((s) => (
                  <li key={s.id}>
                    <Link
                      href={session?.user ? `/app/signals/${s.id}` : "/sign-in"}
                      className="flex items-center gap-2 text-sm text-[var(--color-muted-foreground)] hover:text-[var(--color-accent)] transition group"
                    >
                      <ExternalLink className="size-3.5 shrink-0 opacity-0 group-hover:opacity-100 transition" />
                      {s.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </PageContainer>
    </div>
  );
}
