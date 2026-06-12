import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  entityNodes,
  entityRollups,
  entityWeekStats,
  signalEntityMemberships,
  signals,
} from "@/lib/db/schema";
import { EntityWeekChart } from "@/components/EntityWeekChart";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";

const UUID_RX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  if (!UUID_RX.test(id)) return { title: "Entity" };
  const rows = await db.select({ name: entityNodes.name }).from(entityNodes).where(eq(entityNodes.id, id)).limit(1);
  return { title: rows[0]?.name ? `${rows[0].name} · Entity` : "Entity" };
}

export default async function EntityTrendDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!UUID_RX.test(id)) notFound();

  const entityRow = await db.select().from(entityNodes).where(eq(entityNodes.id, id)).limit(1);
  if (!entityRow.length) notFound();
  const entity = entityRow[0]!;

  const linkedSignals = await db
    .select({
      sid: signals.id,
      title: signals.title,
      category: signals.category,
      ingestedAt: signals.ingestedAt,
      role: signalEntityMemberships.role,
    })
    .from(signalEntityMemberships)
    .innerJoin(signals, eq(signalEntityMemberships.signalId, signals.id))
    .where(eq(signalEntityMemberships.entityId, id))
    .orderBy(desc(signals.ingestedAt))
    .limit(80);

  const latestRollup =
    (
      await db
        .select()
        .from(entityRollups)
        .where(eq(entityRollups.entityId, id))
        .orderBy(desc(entityRollups.weekIso))
        .limit(1)
    )[0] ?? null;

  const weekly = await db
    .select()
    .from(entityWeekStats)
    .where(eq(entityWeekStats.entityId, id))
    .orderBy(asc(entityWeekStats.weekIso));

  const chartData = weekly.map((w) => ({
    week: w.weekIso,
    count: w.signalCount ?? 0,
    avgScore: w.avgScore != null ? Number(w.avgScore) : null,
  }));

  return (
    <PageContainer className="max-w-4xl">
      <div className="mb-6">
        <Link
          href="/app/trends?tab=entities"
          className="text-sm text-[var(--color-muted-foreground)] hover:text-[var(--color-accent)] transition"
        >
          ← Back to entities
        </Link>
      </div>

      <PageHeader
        title={entity.name}
        description={`Market entity · ${entity.kind}`}
        badge={{ label: entity.kind, variant: "info" }}
      />

      <section className="mb-8">
        <h2 className="text-sm font-semibold text-[var(--color-foreground)] mb-3">Signal volume by week</h2>
        <EntityWeekChart data={chartData} />
      </section>

      {latestRollup && (
        <section className="mb-8">
          <Card>
            <CardHeader>
              <CardTitle>Intelligence summary</CardTitle>
              <StatusBadge variant="default">{latestRollup.weekIso}</StatusBadge>
            </CardHeader>
            <CardContent>
              <article className="text-sm text-[var(--color-foreground)] leading-relaxed whitespace-pre-wrap">
                {latestRollup.summaryMd}
              </article>
              <p className="mt-4 text-xs text-[var(--color-muted-foreground)]">
                Generated {latestRollup.generatedAt?.toISOString?.()?.slice(0, 10) ?? "—"} · model{" "}
                {latestRollup.model ?? "—"}
              </p>
            </CardContent>
          </Card>
        </section>
      )}

      <section>
        <h2 className="text-sm font-semibold text-[var(--color-foreground)] mb-3">
          Linked signals ({linkedSignals.length})
        </h2>
        <div className="space-y-2">
          {linkedSignals.map((row) => (
            <Link key={`${String(row.sid)}-${row.role}`} href={`/app/signals/${row.sid}`}>
              <Card className="group">
                <CardContent className="py-4 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--color-foreground)] group-hover:text-[var(--color-accent)] transition leading-snug">
                      {row.title}
                    </p>
                    <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">{row.category}</p>
                  </div>
                  <StatusBadge variant="default">{row.role}</StatusBadge>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
        {linkedSignals.length === 0 && (
          <Card>
            <CardContent className="py-8 text-center text-sm text-[var(--color-muted-foreground)]">
              No linked signals yet — entity assignment runs after ingest.
            </CardContent>
          </Card>
        )}
      </section>
    </PageContainer>
  );
}
