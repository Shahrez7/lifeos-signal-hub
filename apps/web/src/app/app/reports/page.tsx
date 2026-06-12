import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { contentItems } from "@/lib/db/schema";
import { eq, desc } from "drizzle-orm";
import { getUserPlan } from "@/lib/entitlements";
import { BookOpen, Lock, ArrowRight } from "lucide-react";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { LinkButton } from "@/components/ui/link-button";

export const metadata: Metadata = { title: "Reports" };
export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const session = await requireSession();
  const userId = session.user.id;
  const plan = await getUserPlan(userId);

  const reports = await db
    .select({
      id: contentItems.id,
      title: contentItems.title,
      type: contentItems.type,
      weekIso: contentItems.weekIso,
      publishedAt: contentItems.publishedAt,
      status: contentItems.status,
    })
    .from(contentItems)
    .where(eq(contentItems.status, "published"))
    .orderBy(desc(contentItems.publishedAt))
    .limit(50);

  const isStarter = plan === "starter";

  return (
    <PageContainer>
      <PageHeader
        title="Reports"
        description={`${reports.length} published editions — weekly intelligence and newsletters ready to read.`}
        actions={
          !isStarter ? (
            <LinkButton href="/app/settings/newsletter" variant="secondary">
              Newsletter settings
            </LinkButton>
          ) : (
            <LinkButton href="/pricing">Upgrade to read</LinkButton>
          )
        }
      />

      <div className="grid gap-4 md:grid-cols-2">
        {reports.map((r) => {
          const typeLabel =
            r.type === "newsletter" ? "Newsletter" : r.type.replace(/_/g, " ");
          const dateStr = r.publishedAt
            ? new Date(r.publishedAt).toLocaleDateString("en-US", {
                month: "long",
                day: "numeric",
                year: "numeric",
              })
            : null;

          return (
            <Card key={r.id} className="flex flex-col h-full">
              <CardHeader>
                <div className="flex items-center gap-2 mb-2">
                  <BookOpen className="size-4 text-[var(--color-accent)]" />
                  <StatusBadge variant="default">{typeLabel}</StatusBadge>
                  {r.weekIso && (
                    <span className="text-xs text-[var(--color-muted-foreground)]">Week {r.weekIso}</span>
                  )}
                </div>
                <CardTitle>{r.title}</CardTitle>
              </CardHeader>
              <CardContent className="flex-1 pt-0">
                <p className="text-sm text-[var(--color-muted-foreground)]">
                  Curated analysis from your signal pipeline — operator-ready narrative for the week.
                </p>
              </CardContent>
              <CardFooter className="justify-between">
                {dateStr && <span>{dateStr}</span>}
                {isStarter ? (
                  <Link
                    href="/pricing"
                    className="inline-flex items-center gap-1 text-sm font-medium text-[var(--color-muted-foreground)] hover:text-[var(--color-accent)]"
                  >
                    <Lock className="size-3.5" />
                    Upgrade
                  </Link>
                ) : (
                  <Link
                    href={`/app/reports/${r.id}`}
                    className="inline-flex items-center gap-1 text-sm font-medium text-[var(--color-accent)] hover:underline"
                  >
                    Open report
                    <ArrowRight className="size-3.5" />
                  </Link>
                )}
              </CardFooter>
            </Card>
          );
        })}
      </div>

      {reports.length === 0 && (
        <EmptyState
          icon={<BookOpen className="size-10" />}
          title="No reports published yet"
          description="Generate content from the internal dashboard to populate this archive."
        />
      )}
    </PageContainer>
  );
}
