import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { getPublishedReport, getReportRelatedSignals } from "@/lib/content";
import { checkEntitlement } from "@/lib/entitlements";
import { ArrowLeft, Lock, ExternalLink } from "lucide-react";
import { PageContainer } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { LinkButton } from "@/components/ui/link-button";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const item = await getPublishedReport(id);
  return { title: item?.title ?? "Report" };
}

export default async function ReportDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireSession();
  const userId = session.user.id;

  const [item, canRead] = await Promise.all([
    getPublishedReport(id),
    checkEntitlement(userId, "hasOperatorActions"),
  ]);

  if (!item) notFound();

  const isNewsletter = item.type === "newsletter";
  const relatedSignals = await getReportRelatedSignals(item.weekIso);
  const typeLabel = item.type.replace("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <PageContainer className="max-w-3xl">
      <Link
        href="/app/reports"
        className="inline-flex items-center gap-2 text-sm text-[var(--color-muted-foreground)] hover:text-[var(--color-accent)] transition mb-6"
      >
        <ArrowLeft className="size-4" />
        Back to reports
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

      {canRead ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{isNewsletter ? "Intelligence brief" : "Full report"}</CardTitle>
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
          {(item.bodyMd || item.bodyHtml) && (
            <Card className="mb-5">
              <CardHeader>
                <CardTitle className="text-base">Preview</CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <pre className="whitespace-pre-wrap font-sans text-sm text-[var(--color-foreground)] leading-relaxed">
                  {(item.bodyMd ?? "").slice(0, 600)}…
                </pre>
              </CardContent>
            </Card>
          )}
          <Card className="text-center border-[var(--color-accent)]/20 bg-[var(--color-accent-muted)]">
            <CardContent className="py-10 space-y-3">
              <Lock className="size-8 mx-auto text-[var(--color-accent)]/60" />
              <p className="text-sm font-medium text-[var(--color-foreground)]">
                {isNewsletter ? "Full briefing available on Pro" : "Full report available on Pro"}
              </p>
              <LinkButton href="/pricing">Upgrade to Pro</LinkButton>
            </CardContent>
          </Card>
        </>
      )}

      {relatedSignals.length > 0 && (
        <Card className="mt-8">
          <CardHeader>
            <CardTitle className="text-base">Signals in this edition ({relatedSignals.length})</CardTitle>
          </CardHeader>
          <CardContent className="pt-0 space-y-2">
            {relatedSignals.map((s) => (
              <Link
                key={s.id}
                href={`/app/signals/${s.id}`}
                className="flex items-center gap-2 text-sm text-[var(--color-muted-foreground)] hover:text-[var(--color-accent)] transition group"
              >
                <ExternalLink className="size-3.5 shrink-0 opacity-0 group-hover:opacity-100 transition" />
                {s.title}
              </Link>
            ))}
          </CardContent>
        </Card>
      )}
    </PageContainer>
  );
}
