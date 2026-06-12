import { db } from "@/lib/db/client";
import {
  signals, signalScores, sources, analyses, savedSignals, watchlistItems,
  clusterSignals, clusters, opportunities,
} from "@/lib/db/schema";
import { eq, desc, isNull, and, ilike, or, lt, gte, ne, count, inArray, notInArray, asc, sql, type SQL } from "drizzle-orm";
import type { AnalysisRow } from "./signal-intelligence";
import { cleanSignalText } from "./signal-text";

export type SignalRow = {
  id: string;
  title: string;
  url: string | null;
  summary: string | null;
  category: string;
  source: string;
  score: number | null;
  date: string;
  publishedAt: Date | null;
  ingestedAt: Date | null;
};

/** Unscored rows last; then newest published / ingested first. */
const feedSort = [
  sql`${signalScores.score} desc nulls last`,
  desc(signals.publishedAt),
  desc(signals.ingestedAt),
] as const;
const latestFirstSort = [
  desc(signals.ingestedAt),
  desc(signals.publishedAt),
] as const;

export type SignalDetail = SignalRow & {
  sourceId: string | null;
  analyses: Array<{ dimension: string; body: string }>;
};

export type SignalClusterInfo = {
  id: string;
  label: string;
  momentum: string;
  velocityPct: number;
  signalCount: number;
  description: string | null;
};

export type OpportunityBrief = {
  id: string;
  title: string;
  score: number | null;
  technology: string | null;
};

export async function getAnalysesBySignalIds(signalIds: string[]): Promise<Map<string, AnalysisRow[]>> {
  if (signalIds.length === 0) return new Map();

  const rows = await db
    .select({ signalId: analyses.signalId, dimension: analyses.dimension, body: analyses.body })
    .from(analyses)
    .where(inArray(analyses.signalId, signalIds));

  const map = new Map<string, AnalysisRow[]>();
  for (const row of rows) {
    const list = map.get(row.signalId) ?? [];
    list.push({ dimension: row.dimension, body: row.body });
    map.set(row.signalId, list);
  }
  return map;
}

export async function getTopSignalIdsForInterests(categories: string[], limit = 5): Promise<string[]> {
  const baseConditions = [isNull(signals.duplicateOf)];

  const fetchTop = async (withCategories: boolean) => {
    const conditions = [...baseConditions];
    if (withCategories && categories.length > 0) {
      conditions.push(inArray(signals.category, categories as Array<typeof signals.category.enumValues[number]>));
    }
    const rows = await db
      .select({ id: signals.id })
      .from(signals)
      .leftJoin(signalScores, and(eq(signalScores.signalId, signals.id), eq(signalScores.scorer, "lifeos-v1")))
      .where(and(...conditions))
      .orderBy(...feedSort)
      .limit(limit);
    return rows.map((r) => r.id);
  };

  if (categories.length === 0) return fetchTop(false);

  const matched = await fetchTop(true);
  if (matched.length >= limit) return matched;

  const fallback = await fetchTop(false);
  const seen = new Set(matched);
  for (const id of fallback) {
    if (!seen.has(id)) matched.push(id);
    if (matched.length >= limit) break;
  }
  return matched;
}

const publicSignalSelect = {
  id:          signals.id,
  title:       signals.title,
  url:         signals.url,
  summary:     signals.summaryRaw,
  category:    signals.category,
  source:      sources.name,
  score:       signalScores.score,
  publishedAt: signals.publishedAt,
  ingestedAt:  signals.ingestedAt,
};

async function fetchPublicSignalRows(
  where: ReturnType<typeof and>,
  limit: number,
  sort: "top" | "latest" = "top",
): Promise<SignalRow[]> {
  const rows = await db
    .select(publicSignalSelect)
    .from(signals)
    .leftJoin(sources, eq(signals.sourceId, sources.id))
    .leftJoin(signalScores, and(eq(signalScores.signalId, signals.id), eq(signalScores.scorer, "lifeos-v1")))
    .where(where)
    .orderBy(...(sort === "latest" ? latestFirstSort : feedSort))
    .limit(limit);

  return rows.map(mapRow);
}

export async function getActiveSourceCount(): Promise<number> {
  const rows = await db.select({ name: sources.name, url: sources.url }).from(sources);
  return new Set(rows.map((r) => r.url || r.name)).size;
}

/** Curated homepage samples; fills with top-scored signals when fewer than `limit` are flagged. */
export async function getPublicSampleSignals(limit = 5): Promise<SignalRow[]> {
  try {
    const sampled = await fetchPublicSignalRows(
      and(isNull(signals.duplicateOf), eq(signals.isPublicSample, true)),
      limit,
      "top",
    );
    if (sampled.length >= limit) return sampled;

    const fillWhere =
      sampled.length > 0
        ? and(isNull(signals.duplicateOf), notInArray(signals.id, sampled.map((s) => s.id)))
        : isNull(signals.duplicateOf);
    const fill = await fetchPublicSignalRows(fillWhere, limit - sampled.length);
    return [...sampled, ...fill];
  } catch {
    return getPublicSignals(limit);
  }
}

export async function getPublicSignals(limit = 25, sort: "top" | "latest" = "latest"): Promise<SignalRow[]> {
  return fetchPublicSignalRows(isNull(signals.duplicateOf), limit, sort);
}

export type TrendingCluster = {
  id: string;
  label: string;
  momentum: string;
  velocityPct: number;
  signalCount: number;
};

export async function getTrendingClusters(limit = 6): Promise<TrendingCluster[]> {
  const rows = await db
    .select({
      id:          clusters.id,
      label:       clusters.label,
      momentum:    clusters.momentum,
      velocityPct: clusters.velocityPct,
      signalCount: clusters.signalCount,
    })
    .from(clusters)
    .orderBy(desc(clusters.velocityPct))
    .limit(limit);

  return rows;
}

function interestBoostSql(categories: string[], keywords: string[]): SQL | null {
  const tiers: SQL[] = [];

  if (keywords.length > 0) {
    const kwMatch = sql.join(
      keywords.map(
        (kw) =>
          sql`(${signals.title} ILIKE ${`%${kw}%`} OR ${signals.summaryRaw} ILIKE ${`%${kw}%`})`,
      ),
      sql` OR `,
    );
    tiers.push(sql`WHEN ${kwMatch} THEN 0`);
  }

  if (categories.length > 0) {
    tiers.push(
      sql`WHEN ${signals.category} IN (${sql.join(
        categories.map((c) => sql`${c}`),
        sql`, `,
      )}) THEN ${keywords.length > 0 ? 1 : 0}`,
    );
  }

  if (tiers.length === 0) return null;
  return sql`CASE ${sql.join(tiers, sql` `)} ELSE ${tiers.length} END`;
}

export async function getPaginatedSignals(opts: {
  limit?: number;
  offset?: number;
  category?: string;
  userId?: string;
  searchQ?: string;
  hoursDelay?: number;
  interestCategories?: string[];
  interestKeywords?: string[];
}): Promise<{ signals: SignalRow[]; total: number }> {
  const {
    limit = 50,
    offset = 0,
    category,
    searchQ,
    hoursDelay = 0,
    interestCategories = [],
    interestKeywords = [],
  } = opts;

  const conditions: Parameters<typeof and> = [isNull(signals.duplicateOf)];
  if (category && category !== "All") conditions.push(eq(signals.category, category as typeof signals.category.enumValues[number]));
  if (searchQ) conditions.push(or(ilike(signals.title, `%${searchQ}%`), ilike(signals.summaryRaw, `%${searchQ}%`)));
  if (hoursDelay > 0) {
    const cutoff = new Date(Date.now() - hoursDelay * 60 * 60 * 1000);
    conditions.push(lt(signals.ingestedAt, cutoff));
  }

  const where = and(...conditions);

  const boostExpr = interestBoostSql(interestCategories, interestKeywords);
  const interestBoost = boostExpr ? asc(boostExpr) : null;

  const orderBy = interestBoost
    ? [interestBoost, ...feedSort]
    : [...feedSort];

  const [rows, countResult] = await Promise.all([
    db.select({
      id:          signals.id,
      title:       signals.title,
      url:         signals.url,
      summary:     signals.summaryRaw,
      category:    signals.category,
      source:      sources.name,
      score:       signalScores.score,
      publishedAt: signals.publishedAt,
      ingestedAt:  signals.ingestedAt,
    })
      .from(signals)
      .leftJoin(sources, eq(signals.sourceId, sources.id))
      .leftJoin(signalScores, and(eq(signalScores.signalId, signals.id), eq(signalScores.scorer, "lifeos-v1")))
      .where(where)
      .orderBy(...orderBy)
      .limit(limit)
      .offset(offset),
    db.select({ total: count() }).from(signals).where(where).then((r) => r[0]?.total ?? 0),
  ]);

  return { signals: rows.map(mapRow), total: Number(countResult ?? 0) };
}

const signalSelectFields = {
  id:          signals.id,
  title:       signals.title,
  url:         signals.url,
  summary:     signals.summaryRaw,
  category:    signals.category,
  source:      sources.name,
  score:       signalScores.score,
  publishedAt: signals.publishedAt,
  ingestedAt:  signals.ingestedAt,
};

export async function getSignalDetail(id: string): Promise<SignalDetail | null> {
  const [row] = await db
    .select({
      ...signalSelectFields,
      sourceId: signals.sourceId,
    })
    .from(signals)
    .leftJoin(sources, eq(signals.sourceId, sources.id))
    .leftJoin(signalScores, and(eq(signalScores.signalId, signals.id), eq(signalScores.scorer, "lifeos-v1")))
    .where(eq(signals.id, id))
    .limit(1);

  if (!row) return null;

  const signalAnalyses = await db
    .select({ dimension: analyses.dimension, body: analyses.body })
    .from(analyses)
    .where(eq(analyses.signalId, id));

  const { sourceId, ...rest } = row;
  return { ...mapRow(rest), sourceId: sourceId ?? null, analyses: signalAnalyses };
}

export async function getSignalCluster(signalId: string): Promise<SignalClusterInfo | null> {
  const [row] = await db
    .select({
      id:          clusters.id,
      label:       clusters.label,
      momentum:    clusters.momentum,
      velocityPct: clusters.velocityPct,
      signalCount: clusters.signalCount,
      description: clusters.description,
    })
    .from(clusterSignals)
    .innerJoin(clusters, eq(clusterSignals.clusterId, clusters.id))
    .where(eq(clusterSignals.signalId, signalId))
    .orderBy(asc(clusterSignals.distance))
    .limit(1);

  return row ?? null;
}

export async function getRelatedSignals(signalId: string, limit = 6): Promise<SignalRow[]> {
  const mateRows = await db.execute(sql`
    SELECT s.id, s.title, s.url, s.summary_raw AS summary, s.category,
           src.name AS source, sc.score, s.published_at AS "publishedAt", s.ingested_at AS "ingestedAt"
    FROM cluster_signals cs_self
    JOIN cluster_signals cs_other ON cs_self.cluster_id = cs_other.cluster_id
    JOIN signals s ON s.id = cs_other.signal_id
    LEFT JOIN sources src ON s.source_id = src.id
    LEFT JOIN signal_scores sc ON sc.signal_id = s.id AND sc.scorer = 'lifeos-v1'
    WHERE cs_self.signal_id = ${signalId}::uuid
      AND cs_other.signal_id != ${signalId}::uuid
      AND s.duplicate_of IS NULL
    ORDER BY cs_other.distance ASC NULLS LAST, sc.score DESC NULLS LAST
    LIMIT ${limit}
  `);

  const related = Array.from(mateRows as Iterable<Record<string, unknown>>).map((r) => mapRow(r));
  if (related.length >= 3) return related.slice(0, limit);

  const [current] = await db
    .select({ category: signals.category })
    .from(signals)
    .where(eq(signals.id, signalId))
    .limit(1);
  if (!current) return related;

  const excludeIds = [signalId, ...related.map((r) => r.id)];
  const fallback = await db
    .select(signalSelectFields)
    .from(signals)
    .leftJoin(sources, eq(signals.sourceId, sources.id))
    .leftJoin(signalScores, and(eq(signalScores.signalId, signals.id), eq(signalScores.scorer, "lifeos-v1")))
    .where(and(
      eq(signals.category, current.category),
      isNull(signals.duplicateOf),
      notInArray(signals.id, excludeIds),
    ))
    .orderBy(...feedSort)
    .limit(limit - related.length);

  return [...related, ...fallback.map(mapRow)];
}

export async function getSignalTimeline(signalId: string, limit = 8): Promise<SignalRow[]> {
  const [current] = await db
    .select({ sourceId: signals.sourceId, category: signals.category })
    .from(signals)
    .where(eq(signals.id, signalId))
    .limit(1);
  if (!current) return [];

  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const matchSource = current.sourceId
    ? or(eq(signals.sourceId, current.sourceId), eq(signals.category, current.category))
    : eq(signals.category, current.category);

  const rows = await db
    .select(signalSelectFields)
    .from(signals)
    .leftJoin(sources, eq(signals.sourceId, sources.id))
    .leftJoin(signalScores, and(eq(signalScores.signalId, signals.id), eq(signalScores.scorer, "lifeos-v1")))
    .where(and(
      ne(signals.id, signalId),
      isNull(signals.duplicateOf),
      matchSource,
      gte(signals.publishedAt, since),
    ))
    .orderBy(desc(signals.publishedAt))
    .limit(limit);

  return rows.map(mapRow);
}

export async function getOpportunityForSignal(signalId: string): Promise<OpportunityBrief | null> {
  try {
    const [row] = await db
      .select({
        id:         opportunities.id,
        title:      opportunities.title,
        score:      opportunities.score,
        technology: opportunities.technology,
      })
      .from(opportunities)
      .where(sql`${opportunities.sourceSignalIds} @> ${JSON.stringify([signalId])}::jsonb`)
      .orderBy(desc(opportunities.score))
      .limit(1);

    return row ?? null;
  } catch {
    return null;
  }
}

export async function getSavedSignals(userId: string): Promise<SignalRow[]> {
  const rows = await db
    .select({
      id:          signals.id,
      title:       signals.title,
      url:         signals.url,
      summary:     signals.summaryRaw,
      category:    signals.category,
      source:      sources.name,
      score:       signalScores.score,
      publishedAt: signals.publishedAt,
      ingestedAt:  signals.ingestedAt,
    })
    .from(savedSignals)
    .innerJoin(signals, eq(savedSignals.signalId, signals.id))
    .leftJoin(sources, eq(signals.sourceId, sources.id))
    .leftJoin(signalScores, and(eq(signalScores.signalId, signals.id), eq(signalScores.scorer, "lifeos-v1")))
    .where(and(eq(savedSignals.userId, userId), isNull(signals.duplicateOf)))
    .orderBy(desc(savedSignals.savedAt));
  return rows.map(mapRow);
}

export async function getSavedSignalIds(userId: string): Promise<Set<string>> {
  const rows = await db
    .select({ signalId: savedSignals.signalId })
    .from(savedSignals)
    .where(eq(savedSignals.userId, userId));
  return new Set(rows.map((r) => r.signalId));
}

export async function getWatchlistSignals(watchlistId: string): Promise<SignalRow[]> {
  const rows = await db
    .select({
      id:          signals.id,
      title:       signals.title,
      url:         signals.url,
      summary:     signals.summaryRaw,
      category:    signals.category,
      source:      sources.name,
      score:       signalScores.score,
      publishedAt: signals.publishedAt,
      ingestedAt:  signals.ingestedAt,
    })
    .from(watchlistItems)
    .innerJoin(signals, eq(watchlistItems.signalId, signals.id))
    .leftJoin(sources, eq(signals.sourceId, sources.id))
    .leftJoin(signalScores, and(eq(signalScores.signalId, signals.id), eq(signalScores.scorer, "lifeos-v1")))
    .where(eq(watchlistItems.watchlistId, watchlistId))
    .orderBy(desc(watchlistItems.addedAt));
  return rows.map(mapRow);
}

function mapRow(r: any): SignalRow {
  const published = r.publishedAt ? new Date(r.publishedAt) : null;
  const ingested = r.ingestedAt ? new Date(r.ingestedAt) : null;
  const displayDate = ingested ?? published;
  const showYear =
    displayDate !== null &&
    displayDate.getUTCFullYear() !== new Date().getUTCFullYear();
  return {
    id:          r.id,
    title:       r.title,
    url:         r.url ?? null,
    summary:     cleanSignalText(r.summary, 400),
    category:    r.category,
    source:      r.source ?? "unknown",
    score:       r.score != null ? Number(r.score) : null,
    publishedAt: published,
    ingestedAt:  ingested,
    date:        displayDate
      ? displayDate.toLocaleDateString("en-US", showYear
        ? { month: "short", day: "numeric", year: "numeric" }
        : { month: "short", day: "numeric" })
      : "",
  };
}
