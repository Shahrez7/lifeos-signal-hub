import { createServerFn } from "@tanstack/react-start";
import { db } from "@/db/client";
import { signals, signalScores, sources, ingestRuns, contentItems, clusters, agentRuns, entityNodes, entityWeekStats, entityRollups, signalEntityMemberships } from "@/db/schema";
import { eq, desc, count, gte, and, isNull, sql, inArray, or, ilike, asc } from "drizzle-orm";

export const getDashboard = createServerFn({ method: "GET" }).handler(async () => {
  const [totalRow, topRows, sourcesRows, runsRows, publishedRow, highRow, pendingRow] = await Promise.all([
    db.select({ c: count() }).from(signals).where(isNull(signals.duplicateOf)),
    db
      .select({
        id: signals.id, title: signals.title, summary: signals.summaryRaw,
        category: signals.category, url: signals.url,
        publishedAt: signals.publishedAt, ingestedAt: signals.ingestedAt,
        sourceName: sources.name, sourceKind: sources.kind,
        score: signalScores.score,
      })
      .from(signals)
      .leftJoin(sources,      eq(signals.sourceId, sources.id))
      .leftJoin(signalScores, and(eq(signalScores.signalId, signals.id), eq(signalScores.scorer, "lifeos-v1")))
      .where(isNull(signals.duplicateOf))
      .orderBy(desc(signals.ingestedAt))
      .limit(40),
    db.select({ id: sources.id, name: sources.name, kind: sources.kind, lastRunAt: sources.lastRunAt, enabled: sources.enabled })
      .from(sources),
    db.select({ startedAt: ingestRuns.startedAt, itemsNew: ingestRuns.itemsNew, itemsSeen: ingestRuns.itemsSeen, error: ingestRuns.error })
      .from(ingestRuns).orderBy(desc(ingestRuns.startedAt)).limit(1),
    db.select({ c: count() }).from(contentItems).where(eq(contentItems.status, "published")),
    db.select({ score: signalScores.score }).from(signalScores)
      .where(and(eq(signalScores.scorer, "lifeos-v1"), gte(signalScores.score, 80))),
    db.select({ c: count() }).from(contentItems).where(eq(contentItems.status, "ready")),
  ]);

  const top = topRows.map((s) => ({
    id:       s.id,
    title:    s.title,
    summary:  s.summary ?? "",
    category: s.category,
    url:      s.url ?? "",
    source:   s.sourceName ?? s.sourceKind ?? "unknown",
    date:     (s.publishedAt ?? s.ingestedAt)?.toISOString().slice(0, 10) ?? "",
    score:    s.score ?? 0,
  })).sort((a, b) => b.score - a.score);

  return {
    totalSignals:    totalRow[0]?.c ?? 0,
    topSignals:      top.slice(0, 10),
    activitySignals: top.slice(0, 12),
    sources:         sourcesRows,
    lastRun:         runsRows[0] ?? null,
    publishedCount:    publishedRow[0]?.c ?? 0,
    highSignalCount:   highRow.length,
    pendingApprovals:  pendingRow[0]?.c ?? 0,
  };
});

function mapSignalRow(s: any) {
  return {
    id:       s.id,
    title:    s.title ?? "",
    summary:  s.summary ?? "",
    category: s.category ?? "Uncategorized",
    url:      s.url ?? "",
    source:   s.sourceName ?? "—",
    date:     (s.publishedAt ?? s.ingestedAt)?.toISOString().slice(0, 10) ?? "",
    score:    s.score ?? 0,
  };
}

// Paginated archive — for the /archive table view
export const getArchive = createServerFn({ method: "GET" })
  .inputValidator((raw: unknown) => raw as { offset?: number; limit?: number; q?: string })
  .handler(async ({ data }) => {
    const offset = data.offset ?? 0;
    const limit  = Math.min(data.limit ?? 50, 200);
    const q      = data.q ?? "";

    const textFilter = q
      ? or(ilike(signals.title, `%${q}%`), ilike(signals.summaryRaw, `%${q}%`))
      : undefined;
    const where = textFilter ? and(isNull(signals.duplicateOf), textFilter) : isNull(signals.duplicateOf);

    const [countRow, rows] = await Promise.all([
      db.select({ c: count() }).from(signals).where(where),
      db
        .select({
          id: signals.id, title: signals.title, summary: signals.summaryRaw,
          category: signals.category, url: signals.url,
          publishedAt: signals.publishedAt, ingestedAt: signals.ingestedAt,
          sourceName: sources.name, score: signalScores.score,
        })
        .from(signals)
        .leftJoin(sources,      eq(signals.sourceId, sources.id))
        .leftJoin(signalScores, and(eq(signalScores.signalId, signals.id), eq(signalScores.scorer, "lifeos-v1")))
        .where(where)
        .orderBy(desc(signals.ingestedAt))
        .limit(limit)
        .offset(offset),
    ]);

    return { rows: rows.map(mapSignalRow), total: countRow[0]?.c ?? 0 };
  });

// Paginated feed — for the /signals browse view (sorted by score)
export const getSignalsFeed = createServerFn({ method: "GET" })
  .inputValidator((raw: unknown) => raw as { offset?: number; limit?: number; category?: string })
  .handler(async ({ data }) => {
    const offset   = data.offset ?? 0;
    const limit    = Math.min(data.limit ?? 50, 200);
    const category = data.category ?? "";

    const catFilter = category && category !== "All" ? eq(signals.category, category as any) : undefined;
    const where = catFilter ? and(isNull(signals.duplicateOf), catFilter) : isNull(signals.duplicateOf);

    const [countRow, rows] = await Promise.all([
      db.select({ c: count() }).from(signals).where(where),
      db
        .select({
          id: signals.id, title: signals.title, summary: signals.summaryRaw,
          category: signals.category, url: signals.url,
          publishedAt: signals.publishedAt, ingestedAt: signals.ingestedAt,
          sourceName: sources.name, score: signalScores.score,
        })
        .from(signals)
        .leftJoin(sources,      eq(signals.sourceId, sources.id))
        .leftJoin(signalScores, and(eq(signalScores.signalId, signals.id), eq(signalScores.scorer, "lifeos-v1")))
        .where(where)
        .orderBy(desc(signalScores.score), desc(signals.ingestedAt))
        .limit(limit)
        .offset(offset),
    ]);

    return { signals: rows.map(mapSignalRow), total: countRow[0]?.c ?? 0 };
  });

// Fetch specific signals by ID — used to hydrate search result IDs into full rows
export const getSignalsByIds = createServerFn({ method: "GET" })
  .inputValidator((raw: unknown) => raw as { ids: string[] })
  .handler(async ({ data }) => {
    if (!data.ids?.length) return [];
    const rows = await db
      .select({
        id: signals.id, title: signals.title, summary: signals.summaryRaw,
        category: signals.category, url: signals.url,
        publishedAt: signals.publishedAt, ingestedAt: signals.ingestedAt,
        sourceName: sources.name, score: signalScores.score,
      })
      .from(signals)
      .leftJoin(sources,      eq(signals.sourceId, sources.id))
      .leftJoin(signalScores, and(eq(signalScores.signalId, signals.id), eq(signalScores.scorer, "lifeos-v1")))
      .where(inArray(signals.id, data.ids))
      .orderBy(desc(signalScores.score));
    // Preserve search-result order
    const idOrder = new Map(data.ids.map((id, i) => [id, i]));
    return rows.map(mapSignalRow).sort((a, b) => (idOrder.get(a.id) ?? 999) - (idOrder.get(b.id) ?? 999));
  });

export const getContentStats = createServerFn({ method: "GET" }).handler(async () => {
  const [readyRow, publishedRow, weekRow] = await Promise.all([
    db.select({ c: count() }).from(contentItems).where(eq(contentItems.status, "ready")),
    db.select({ c: count() }).from(contentItems).where(eq(contentItems.status, "published")),
    db.select({ c: count() }).from(contentItems).where(
      sql`week_iso = to_char(NOW(), 'IYYY-"W"IW')`
    ),
  ]);
  return {
    ready:     readyRow[0]?.c ?? 0,
    published: publishedRow[0]?.c ?? 0,
    thisWeek:  weekRow[0]?.c ?? 0,
  };
});

export const getPipelineStatus = createServerFn({ method: "GET" }).handler(async () => {
  const checks = await Promise.allSettled([
    fetch("http://localhost:8001/health",   { signal: AbortSignal.timeout(3000) }),
    fetch("http://localhost:6333/healthz",  { signal: AbortSignal.timeout(3000) }),
    fetch("http://localhost:7700/health",   { signal: AbortSignal.timeout(3000) }),
    fetch("http://localhost:8233",          { signal: AbortSignal.timeout(3000) }),
  ]);
  const [worker, qdrant, meili, temporal] = checks.map(
    (r) => r.status === "fulfilled" && r.value.ok
  );
  return { worker, qdrant, meili, temporal };
});

export const getWeeklyCost = createServerFn({ method: "GET" }).handler(async () => {
  const [row] = await db
    .select({ total: sql<string>`COALESCE(SUM(cost_usd), 0)::text` })
    .from(agentRuns)
    .where(sql`created_at >= DATE_TRUNC('week', NOW())`);
  return { costUsd: parseFloat(row?.total ?? "0") };
});

export const getVelocityData = createServerFn({ method: "GET" }).handler(async () => {
  const rows = await db.execute(sql`
    SELECT
      TO_CHAR(DATE_TRUNC('month', published_at AT TIME ZONE 'UTC'), 'YYYY-MM') AS period,
      COUNT(*)::int AS count
    FROM signals
    WHERE published_at >= NOW() - INTERVAL '12 months'
      AND published_at < DATE_TRUNC('month', NOW())
      AND duplicate_of IS NULL
    GROUP BY 1
    ORDER BY 1 ASC
  `);
  return (rows as any[]).map((r) => ({ period: String(r.period), count: Number(r.count) }));
});

// ─── Trend analysis helpers ────────────────────────────────────────────────
// Uses three industry-standard signals combined into one trend score:
//   1. OLS linear regression slope — is the long-term series consistently rising?
//   2. MACD (3-month vs 9-month SMA crossover) — has the recent average crossed
//      above/below the longer-term baseline? (same concept as financial MACD)
//   3. Z-score of the most recent complete month vs the historical mean —
//      is last month unusually high or low compared to the full history?
//
// Combined score is immune to the partial-current-month artifact because all
// three signals operate exclusively on COMPLETE historical months.

function olsSlope(series: number[]): { slope: number; r2: number; mean: number } {
  const n = series.length;
  if (n < 2) return { slope: 0, r2: 0, mean: series[0] ?? 0 };
  const meanX = (n - 1) / 2;
  const mean  = series.reduce((a, b) => a + b, 0) / n;
  const ssXX  = series.reduce((s, _, i) => s + (i - meanX) ** 2, 0);
  const ssXY  = series.reduce((s, y, i) => s + (i - meanX) * (y - mean), 0);
  const slope = ssXX > 0 ? ssXY / ssXX : 0;
  const ssTot = series.reduce((s, y) => s + (y - mean) ** 2, 0);
  const ssRes = series.reduce((s, y, i) => s + (y - (mean + slope * (i - meanX))) ** 2, 0);
  const r2    = ssTot > 0 ? Math.max(0, 1 - ssRes / ssTot) : 0;
  return { slope, r2, mean };
}

function sma(series: number[], period: number): number {
  const window = series.slice(-period);
  return window.reduce((a, b) => a + b, 0) / window.length;
}

function stddev(series: number[], mean: number): number {
  if (series.length < 2) return 0;
  return Math.sqrt(series.reduce((s, y) => s + (y - mean) ** 2, 0) / series.length);
}

function trendAnalysis(series: number[]): {
  momentum: "rising" | "stable" | "fading";
  velocityPct: number;
  trendScore: number;
} {
  if (series.length < 3) return { momentum: "stable", velocityPct: 0, trendScore: 0 };

  // 1. OLS regression on the full history
  const { slope, r2, mean } = olsSlope(series);
  // Normalised slope: monthly growth rate as a fraction of the mean level
  const normSlope = mean > 0 ? slope / mean : 0;

  // 2. MACD — 3-month SMA vs 9-month SMA (fall back to full series if < 9 pts)
  const shortPeriod = 3;
  const longPeriod  = Math.min(9, series.length);
  const shortSma    = sma(series, shortPeriod);
  const longSma     = sma(series, longPeriod);
  const macdRatio   = longSma > 0 ? (shortSma - longSma) / longSma : 0;

  // 3. Z-score of the most recent complete month
  const sd     = stddev(series, mean);
  const zScore = sd > 0 ? (series[series.length - 1] - mean) / sd : 0;
  const zNorm  = zScore / 3; // normalise to roughly [-1, 1] range

  // 4. Weighted composite — regression carries the most weight because it
  //    captures sustained direction, not just a recent blip
  const trendScore = 0.50 * normSlope + 0.35 * macdRatio + 0.15 * zNorm;

  // 5. Require some regression confidence (r²) before trusting the slope;
  //    fall back to MACD alone for noisy / short series
  const effectiveScore = r2 >= 0.15 ? trendScore : 0.60 * macdRatio + 0.40 * zNorm;

  // 6. Velocity shown in the UI: annualised growth rate from the regression slope
  const velocityPct = Math.round(normSlope * 100);

  const momentum: "rising" | "stable" | "fading" =
    effectiveScore >  0.08 ? "rising"  :
    effectiveScore < -0.08 ? "fading"  : "stable";

  return { momentum, velocityPct, trendScore: Math.round(effectiveScore * 100) / 100 };
}

export const getClusters = createServerFn({ method: "GET" }).handler(async () => {
  // Cluster metadata + this/prev month live counts
  const clusterRows = await db.execute(sql`
    SELECT
      c.id::text,
      c.label,
      c.week_iso   AS "weekIso",
      c.description,
      COUNT(CASE WHEN TO_CHAR(s.published_at AT TIME ZONE 'UTC','YYYY-MM')
                      = TO_CHAR(NOW(),'YYYY-MM')                         THEN 1 END)::int AS "thisMo",
      COUNT(CASE WHEN TO_CHAR(s.published_at AT TIME ZONE 'UTC','YYYY-MM')
                      = TO_CHAR(NOW() - INTERVAL '1 month','YYYY-MM')    THEN 1 END)::int AS "prevMo"
    FROM clusters c
    LEFT JOIN cluster_signals cs ON cs.cluster_id = c.id
    LEFT JOIN signals s ON s.id = cs.signal_id AND s.duplicate_of IS NULL
    GROUP BY c.id, c.label, c.week_iso, c.description
    HAVING COUNT(CASE WHEN TO_CHAR(s.published_at AT TIME ZONE 'UTC','YYYY-MM')
                           = TO_CHAR(NOW() - INTERVAL '1 month','YYYY-MM') THEN 1 END) > 0
    ORDER BY "prevMo" DESC
    LIMIT 20
  `);

  const ids = clusterRows.map((r: Record<string, unknown>) => String(r.id));
  if (ids.length === 0) return [];

  // Compute monthly history directly from cluster_signals+signals so we don't
  // depend on cluster_history snapshots being populated. Excludes the current
  // partial month to avoid distortion in the trend algorithm.
  const monthlyRows = await db.execute(sql`
    SELECT
      cs.cluster_id::text                                                        AS "clusterId",
      TO_CHAR(DATE_TRUNC('month', s.published_at AT TIME ZONE 'UTC'), 'YYYY-MM') AS "monthIso",
      COUNT(*)::int                                                               AS "count"
    FROM cluster_signals cs
    JOIN signals s ON s.id = cs.signal_id AND s.duplicate_of IS NULL
    WHERE cs.cluster_id = ANY(ARRAY[${sql.raw(ids.map((id) => `'${id}'::uuid`).join(","))}])
      AND s.published_at >= NOW() - INTERVAL '13 months'
      AND s.published_at <  DATE_TRUNC('month', NOW())
    GROUP BY cs.cluster_id, 2
    ORDER BY cs.cluster_id, 2 ASC
  `);

  const hist = new Map<string, number[]>();
  for (const row of monthlyRows as Record<string, unknown>[]) {
    const cid = String(row.clusterId);
    if (!hist.has(cid)) hist.set(cid, []);
    hist.get(cid)!.push(Number(row.count));
  }

  return clusterRows.map((r: Record<string, unknown>) => {
    const thisMo = Number(r.thisMo ?? 0);
    const prevMo = Number(r.prevMo ?? 0);
    const series = hist.get(String(r.id)) ?? [];
    const trend  = trendAnalysis(series);

    return {
      id:          String(r.id),
      label:       String(r.label),
      weekIso:     String(r.weekIso ?? ""),
      description: r.description ? String(r.description) : null,
      signalCount: thisMo,
      prevCount:   prevMo,
      velocityPct: trend.velocityPct,
      momentum:    trend.momentum,
    };
  });
});

const ENTITY_UUID_RX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type EntityTrendRow = { id: string; name: string; kind: string; activity: number };

/** Companies / products ranked by summed weekly cohort stats — mirrors product Trends → entities tab. */
export const getEntityTrendsRanking = createServerFn({ method: "GET" }).handler(async (): Promise<EntityTrendRow[]> => {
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

  return all
    .map((e) => ({
      id: String(e.id),
      name: e.name,
      kind: e.kind,
      activity: totals.get(String(e.id)) ?? 0,
    }))
    .sort((a, b) => b.activity - a.activity || a.name.localeCompare(b.name))
    .slice(0, 60);
});

export type EntityTrendDetailPayload = {
  entity: { id: string; name: string; kind: string };
  weekly: Array<{ week: string; count: number; avgScore: number | null }>;
  rollup: {
    weekIso: string;
    summaryMd: string;
    model: string | null;
    generatedAt: Date | string | null;
  } | null;
  signals: Array<{
    id: string;
    title: string;
    category: string;
    ingestedAt: Date | string | null;
    role: string;
    url: string | null;
  }>;
};

export const getEntityTrendDetail = createServerFn({ method: "GET" })
  .inputValidator((raw: unknown) => raw as { id: string })
  .handler(async ({ data }): Promise<EntityTrendDetailPayload | null> => {
    const id = data?.id ?? "";
    if (!ENTITY_UUID_RX.test(id)) return null;

    const entityRows = await db.select().from(entityNodes).where(eq(entityNodes.id, id)).limit(1);
    if (!entityRows.length) return null;
    const entity = entityRows[0]!;

    const linkedSignals = await db
      .select({
        sid: signals.id,
        title: signals.title,
        category: signals.category,
        ingestedAt: signals.ingestedAt,
        role: signalEntityMemberships.role,
        url: signals.url,
      })
      .from(signalEntityMemberships)
      .innerJoin(signals, eq(signalEntityMemberships.signalId, signals.id))
      .where(eq(signalEntityMemberships.entityId, id))
      .orderBy(desc(signals.ingestedAt))
      .limit(80);

    const latestRollupRows = await db
      .select()
      .from(entityRollups)
      .where(eq(entityRollups.entityId, id))
      .orderBy(desc(entityRollups.weekIso))
      .limit(1);
    const latestRollup = latestRollupRows[0] ?? null;

    const weeklyRows = await db
      .select()
      .from(entityWeekStats)
      .where(eq(entityWeekStats.entityId, id))
      .orderBy(asc(entityWeekStats.weekIso));

    const weekly = weeklyRows.map((w) => ({
      week: w.weekIso,
      count: w.signalCount ?? 0,
      avgScore: w.avgScore != null ? Number(w.avgScore) : null,
    }));

    return {
      entity: { id: String(entity.id), name: entity.name, kind: entity.kind },
      weekly,
      rollup: latestRollup
        ? {
            weekIso: latestRollup.weekIso,
            summaryMd: latestRollup.summaryMd,
            model: latestRollup.model ?? null,
            generatedAt: latestRollup.generatedAt,
          }
        : null,
      signals: linkedSignals.map((row) => ({
        id: String(row.sid),
        title: row.title,
        category: row.category,
        ingestedAt: row.ingestedAt,
        role: row.role,
        url: row.url,
      })),
    };
  });
