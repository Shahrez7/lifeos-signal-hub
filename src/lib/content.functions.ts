import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { db } from "@/db/client";
import { contentItems, contentVersions, contentSources, signals, signalScores, sources } from "@/db/schema";
import { eq, desc, and, isNull, sql } from "drizzle-orm";
import { requireAuth } from "@/lib/auth/middleware";

const WORKER_URL = process.env.SYNTHESIS_WORKER_URL ?? "http://localhost:8001";

export const getSignalsForPicker = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .inputValidator((i: unknown) =>
    z.object({ limit: z.number().int().min(1).max(100).optional() }).parse(i ?? {})
  )
  .handler(async ({ data }) => {
    const rows = await db
      .select({
        id:       signals.id,
        title:    signals.title,
        category: signals.category,
        url:      signals.url,
        score:    signalScores.score,
        source:   sources.name,
        publishedAt: signals.publishedAt,
      })
      .from(signals)
      .leftJoin(signalScores, and(eq(signalScores.signalId, signals.id), eq(signalScores.scorer, "lifeos-v1")))
      .leftJoin(sources, eq(signals.sourceId, sources.id))
      .where(isNull(signals.duplicateOf))
      .orderBy(desc(signalScores.score), desc(signals.ingestedAt))
      .limit(data.limit ?? 50);
    return rows.map((r) => ({
      id:       r.id,
      title:    r.title,
      category: r.category,
      url:      r.url ?? "",
      score:    r.score ?? 0,
      source:   r.source ?? "",
      publishedAt: r.publishedAt?.toISOString() ?? "",
    }));
  });

export const getContentItems = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .inputValidator((i: unknown) =>
    z.object({
      status: z.enum(["pending", "generating", "ready", "published", "failed"]).optional(),
      weekIso: z.string().optional(),
    }).parse(i ?? {})
  )
  .handler(async ({ data }) => {
    const conditions: any[] = [];
    if (data.status)  conditions.push(eq(contentItems.status, data.status));
    if (data.weekIso) conditions.push(eq(contentItems.weekIso, data.weekIso));

    const rows = await db
      .select()
      .from(contentItems)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(contentItems.updatedAt))
      .limit(50);

    const metaOf = (m: unknown) => {
      const obj = (m ?? {}) as Record<string, unknown>;
      return {
        model:           String(obj.model ?? ""),
        costUsd:         Number(obj.cost_usd ?? 0),
        signalCount:     Number(obj.signal_count ?? 0),
        debateScore:     obj.debate_score != null ? Number(obj.debate_score) : undefined,
        debateSubscores: obj.debate_subscores as Record<string, number> | undefined,
      };
    };

    // Batch-fetch canonical signal counts (signals from weekly_signal_selections used in each item)
    const itemIds = rows.map((r) => r.id);
    const canonicalMap = new Map<string, number>();
    if (itemIds.length > 0) {
      const canonRows = await db.execute(sql`
        SELECT cs.content_id::text, COUNT(DISTINCT wss.signal_id)::int AS canonical_count
        FROM content_sources cs
        JOIN weekly_signal_selections wss ON wss.signal_id = cs.signal_id
        JOIN content_items ci ON ci.id = cs.content_id AND ci.week_iso = wss.week_iso
        WHERE cs.content_id = ANY(ARRAY[${sql.raw(itemIds.map((id) => `'${id}'::uuid`).join(","))}])
        GROUP BY cs.content_id
      `);
      for (const r of canonRows as any[]) {
        canonicalMap.set(String(r.content_id), Number(r.canonical_count));
      }
    }

    return rows.map((r) => ({
      id:          r.id,
      type:        r.type,
      title:       r.title,
      status:      r.status,
      bodyMd:      r.bodyMd,
      weekIso:     r.weekIso,
      meta:        { ...metaOf(r.meta), canonicalCount: canonicalMap.get(r.id) ?? 0 },
      createdAt:   r.createdAt?.toISOString() ?? "",
      updatedAt:   r.updatedAt?.toISOString() ?? "",
      publishedAt: r.publishedAt?.toISOString() ?? null,
    }));
  });

export const generateWeeklyNewsletter = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((i: unknown) =>
    z.object({ weekIso: z.string().optional() }).parse(i ?? {})
  )
  .handler(async ({ data }) => {
    const resp = await fetch(`${WORKER_URL}/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content_type: "newsletter", week_iso: data.weekIso }),
    });
    if (!resp.ok) throw new Error(`Generation failed: ${await resp.text()}`);
    return resp.json() as Promise<{ content_id: string; title: string; cost_usd: number }>;
  });

export const generateContent = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((i: unknown) =>
    z.object({
      contentType: z.enum(["linkedin_post", "linkedin_article", "x_post", "research_article"]),
      signalIds:   z.array(z.string()).optional(),
      title:       z.string().optional(),
    }).parse(i)
  )
  .handler(async ({ data }) => {
    const resp = await fetch(`${WORKER_URL}/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content_type: data.contentType,
        signal_ids:   data.signalIds?.length ? data.signalIds : undefined,
        title:        data.title,
      }),
    });
    if (!resp.ok) throw new Error(`Generation failed: ${await resp.text()}`);
    return resp.json() as Promise<{ content_id: string; title: string; cost_usd: number }>;
  });

export const generateLinkedInPosts = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((i: unknown) =>
    z.object({ signalIds: z.array(z.string()).min(1).max(7) }).parse(i)
  )
  .handler(async ({ data }) => {
    const results = await Promise.all(
      data.signalIds.map((id) =>
        fetch(`${WORKER_URL}/generate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content_type: "linkedin_post", signal_ids: [id] }),
        }).then((r) => r.json())
      )
    );
    return results as Array<{ content_id: string; title: string }>;
  });

export const generateResearchArticle = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((i: unknown) =>
    z.object({
      signalIds: z.array(z.string()).min(1),
      title: z.string().optional(),
    }).parse(i)
  )
  .handler(async ({ data }) => {
    const resp = await fetch(`${WORKER_URL}/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content_type: "research_article", signal_ids: data.signalIds, title: data.title }),
    });
    if (!resp.ok) throw new Error(`Generation failed: ${await resp.text()}`);
    return resp.json() as Promise<{ content_id: string; title: string; cost_usd: number }>;
  });

export const publishContentItem = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((i: unknown) =>
    z.object({
      id:     z.string().uuid(),
      target: z.enum(["ghost", "listmonk"]),
      listId: z.number().int().optional(),
    }).parse(i)
  )
  .handler(async ({ data }) => {
    const resp = await fetch(`${WORKER_URL}/publish`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content_id: data.id, target: data.target, list_id: data.listId }),
    });
    if (!resp.ok) throw new Error(`Publish failed: ${await resp.text()}`);
    return resp.json() as Promise<{ published: boolean; target: string; url?: string; campaign_id?: number }>;
  });

export const regenerateContentItem = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data }) => {
    const [item] = await db.select().from(contentItems).where(eq(contentItems.id, data.id)).limit(1);
    if (!item) throw new Error("Content item not found");

    // Snapshot current version before regenerating
    const [latestVersion] = await db
      .select({ v: contentVersions.versionNum })
      .from(contentVersions)
      .where(eq(contentVersions.contentId, data.id))
      .orderBy(desc(contentVersions.versionNum))
      .limit(1);

    await db.insert(contentVersions).values({
      contentId:  data.id,
      bodyMd:     item.bodyMd,
      bodyHtml:   item.bodyHtml,
      versionNum: (latestVersion?.v ?? 0) + 1,
    });

    const srcs = await db
      .select({ signalId: contentSources.signalId })
      .from(contentSources)
      .where(eq(contentSources.contentId, data.id));

    const resp = await fetch(`${WORKER_URL}/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content_type: item.type,
        signal_ids:   srcs.length ? srcs.map((s) => s.signalId) : undefined,
        week_iso:     item.weekIso,
        title:        item.title,
      }),
    });
    if (!resp.ok) throw new Error(`Regeneration failed: ${await resp.text()}`);
    const result = await resp.json() as { content_id: string };

    await db.delete(contentItems).where(eq(contentItems.id, data.id));
    return result;
  });

export const sendContentEmail = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((i: unknown) =>
    z.object({ id: z.string().uuid(), toEmail: z.string().email().optional() }).parse(i)
  )
  .handler(async ({ data }) => {
    const resp = await fetch(`${WORKER_URL}/send-email`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ content_id: data.id, to_email: data.toEmail }),
    });
    if (!resp.ok) throw new Error(`Email send failed: ${await resp.text()}`);
    return resp.json() as Promise<{ sent: boolean; to: string; resend_id?: string }>;
  });

export const exportContentMarkdown = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data }) => {
    const [item] = await db.select().from(contentItems).where(eq(contentItems.id, data.id)).limit(1);
    if (!item) throw new Error("Content item not found");
    return {
      filename: `${item.title.replace(/[^a-z0-9]/gi, "-").toLowerCase()}.md`,
      content:  item.bodyMd ?? "",
    };
  });

export const exportArchiveCsv = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async () => {
    const rows = await db
      .select({
        id:       signals.id,
        title:    signals.title,
        url:      signals.url,
        category: signals.category,
        summary:  signals.summaryRaw,
        source:   sources.name,
        score:    signalScores.score,
        date:     signals.publishedAt,
      })
      .from(signals)
      .leftJoin(sources,      eq(signals.sourceId, sources.id))
      .leftJoin(signalScores, and(eq(signalScores.signalId, signals.id), eq(signalScores.scorer, "lifeos-v1")))
      .where(isNull(signals.duplicateOf))
      .orderBy(desc(signals.ingestedAt))
      .limit(100_000);

    const header = "id,title,url,category,source,score,date,summary";
    const csvRows = rows.map((r) =>
      [
        r.id,
        csvEscape(r.title),
        csvEscape(r.url ?? ""),
        r.category,
        csvEscape(r.source ?? ""),
        r.score ?? 0,
        r.date?.toISOString().slice(0, 10) ?? "",
        csvEscape(r.summary ?? ""),
      ].join(",")
    );
    return { csv: [header, ...csvRows].join("\n") };
  });

function csvEscape(val: string): string {
  if (val.includes(",") || val.includes('"') || val.includes("\n")) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}
