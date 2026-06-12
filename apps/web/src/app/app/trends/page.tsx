import type { Metadata } from "next";
import { db } from "@/lib/db/client";
import { clusters, entityNodes, entityWeekStats } from "@/lib/db/schema";
import { desc } from "drizzle-orm";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { TabNav } from "@/components/ui/tabs";
import { TrendsThemesView } from "@/components/trends/TrendsThemesView";
import { TrendsEntitiesView } from "@/components/trends/TrendsEntitiesView";
import type { TrendCluster } from "@/lib/trend-display";

export const metadata: Metadata = { title: "Trends" };
export const revalidate = 600;

export default async function TrendsPage({
  searchParams,
}: {
  searchParams: Promise<{ cluster?: string; tab?: string }>;
}) {
  const { cluster: highlightId, tab } = await searchParams;
  const themeTab = tab !== "entities";

  const clusterRows: TrendCluster[] =
    themeTab || !tab
      ? (
          await db.select().from(clusters).orderBy(desc(clusters.velocityPct)).limit(30)
        ).map((c) => ({
          id: c.id,
          label: c.label,
          momentum: c.momentum,
          velocityPct: c.velocityPct,
          signalCount: c.signalCount,
          description: c.description,
          weekIso: c.weekIso,
        }))
      : [];

  let entityRanked: { id: string; name: string; kind: string; activity: number }[] = [];
  if (tab === "entities") {
    const stats = await db
      .select({
        entityId: entityWeekStats.entityId,
        signalCount: entityWeekStats.signalCount,
      })
      .from(entityWeekStats);

    const totals = new Map<string, number>();
    for (const r of stats) {
      totals.set(String(r.entityId), (totals.get(String(r.entityId)) ?? 0) + (r.signalCount ?? 0));
    }

    const all = await db
      .select({
        id: entityNodes.id,
        name: entityNodes.name,
        kind: entityNodes.kind,
      })
      .from(entityNodes)
      .orderBy(desc(entityNodes.createdAt));

    entityRanked = all
      .map((e) => ({
        id: String(e.id),
        name: e.name,
        kind: e.kind,
        activity: totals.get(String(e.id)) ?? 0,
      }))
      .sort((a, b) => b.activity - a.activity || a.name.localeCompare(b.name))
      .slice(0, 60);
  }

  return (
    <PageContainer>
      <PageHeader
        title="Trends"
        description="Scan what’s rising, stable, or fading — grouped so you can digest themes and market players at a glance."
        badge={
          themeTab && clusterRows.length > 0
            ? { label: `${clusterRows.length} active themes`, variant: "info" }
            : undefined
        }
      />

      <TabNav
        className="mb-8"
        items={[
          { href: "/app/trends?tab=themes", label: "Theme clusters", active: themeTab },
          { href: "/app/trends?tab=entities", label: "Companies & products", active: tab === "entities" },
        ]}
      />

      {themeTab && <TrendsThemesView clusters={clusterRows} highlightId={highlightId} />}
      {tab === "entities" && <TrendsEntitiesView entities={entityRanked} />}
    </PageContainer>
  );
}
