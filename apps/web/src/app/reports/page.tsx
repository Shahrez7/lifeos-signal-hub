import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { getPublishedReports } from "@/lib/content";
import { getServerSession } from "@/lib/auth/session";
import { getUserPlan } from "@/lib/entitlements";
import { BookOpen, Lock } from "lucide-react";
import { PageContainer } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { LinkButton } from "@/components/ui/link-button";

export const metadata: Metadata = {
  title: "Reports & Newsletters",
  description: "Weekly AI intelligence briefings and research reports from LifeOS.",
};

export const revalidate = 300;

export default async function PublicReportsPage() {
  const session = await getServerSession();
  const plan = session?.user ? await getUserPlan(session.user.id) : null;
  const canReadFull = plan && plan !== "starter";
  const reports = await getPublishedReports(50);

  return (
    <div className="min-h-dvh bg-[var(--color-background)]">
      <Navbar />

      <PageContainer className="max-w-3xl py-12">
        <header className="mb-8">
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--color-foreground)]">Reports & newsletters</h1>
          <p className="text-sm text-[var(--color-muted-foreground)] mt-2">
            Published intelligence editions.{" "}
            {canReadFull ? "You have full access." : "Sign in on Pro for full briefings."}
          </p>
        </header>

        <div className="grid gap-3">
          {reports.map((r) => {
            const typeLabel = r.type === "newsletter" ? "Newsletter" : r.type.replace("_", " ");
            return (
              <Link key={r.id} href={`/reports/${r.id}`}>
                <Card className="transition hover:border-[var(--color-border-strong)] hover:shadow-[var(--shadow-sm)]">
                  <CardContent className="pt-5 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                      <BookOpen className="size-5 text-[var(--color-accent)] shrink-0" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <StatusBadge>{typeLabel}</StatusBadge>
                          {r.weekIso && (
                            <span className="text-xs text-[var(--color-muted-foreground)]">W{r.weekIso}</span>
                          )}
                        </div>
                        <h2 className="text-sm font-semibold text-[var(--color-foreground)] truncate">{r.title}</h2>
                        {r.publishedAt && (
                          <p className="text-xs text-[var(--color-muted-foreground)] mt-0.5">
                            {new Date(r.publishedAt).toLocaleDateString("en-US", {
                              month: "long",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </p>
                        )}
                      </div>
                    </div>
                    {!canReadFull && <Lock className="size-4 text-[var(--color-muted-foreground)] shrink-0" />}
                  </CardContent>
                </Card>
              </Link>
            );
          })}
          {reports.length === 0 && (
            <EmptyState title="No reports yet" description="Published editions will appear here." />
          )}
        </div>

        {!session?.user && (
          <div className="text-center pt-8">
            <LinkButton href="/sign-up">Start free trial for full access</LinkButton>
          </div>
        )}
      </PageContainer>
    </div>
  );
}
