import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/middleware";
import { isOperatorOrAdmin } from "@/lib/auth/roles";
import { db } from "@/db/client";
import { sources, signals, ingestRuns } from "@/db/schema";
import { eq, and, desc, count } from "drizzle-orm";
import { fetchBySource } from "@/lib/server/adapters.server";
import { contentHash } from "@/lib/server/hash.server";
import type { RawSignal, SourceKind } from "@/lib/contracts/signals";

async function ingestOneSource(source: { id: string; kind: SourceKind; url: string; name: string }) {
  const [runRow] = await db.insert(ingestRuns)
    .values({ sourceId: source.id, startedAt: new Date() })
    .returning({ id: ingestRuns.id });
  const runId = runRow?.id;

  let items: RawSignal[] = [];
  let error: string | null = null;
  let seen = 0, fresh = 0, failed = 0;

  try {
    items = await fetchBySource(source.kind, source.url);
    seen = items.length;

    if (items.length > 0) {
      const rows = items.map((it) => ({
        sourceId:    source.id,
        externalId:  it.external_id ?? null,
        title:       it.title,
        url:         it.url ?? null,
        summaryRaw:  it.summary ?? null,
        category:    (it.category ?? "Uncategorized") as typeof signals.$inferInsert["category"],
        publishedAt: it.published_at ? new Date(it.published_at) : null,
        contentHash: contentHash([it.title, it.url ?? it.external_id]),
        raw:         (it.raw ?? {}) as Record<string, unknown>,
      }));

      const inserted = await db
        .insert(signals)
        .values(rows)
        .onConflictDoNothing({ target: signals.contentHash })
        .returning({ id: signals.id });
      fresh = inserted.length;
    }
  } catch (e: unknown) {
    error = e instanceof Error ? e.message : String(e);
    failed = seen || 1;
  }

  if (runId) {
    await db.update(ingestRuns).set({
      endedAt: new Date(), itemsSeen: seen, itemsNew: fresh, itemsFailed: failed, error,
    }).where(eq(ingestRuns.id, runId));
  }
  await db.update(sources).set({ lastRunAt: new Date() }).where(eq(sources.id, source.id));
  return { source: source.name, seen, fresh, failed, error };
}

function triggerEmbed() {
  const workerUrl = process.env.SYNTHESIS_WORKER_URL ?? "http://localhost:8001";
  fetch(`${workerUrl}/embed`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ signal_ids: [] }),
  }).catch(() => {});
}

export const runIngestion = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((input: { sourceId?: string }) =>
    z.object({ sourceId: z.string().uuid().optional() }).parse(input)
  )
  .handler(async ({ data, context }) => {
    const ok = await isOperatorOrAdmin(context.userId);
    if (!ok) throw new Response("Forbidden", { status: 403 });

    const all = await db.select().from(sources).where(eq(sources.enabled, true));
    const rows = data.sourceId ? all.filter((s) => s.id === data.sourceId) : all;

    const results = [];
    for (const s of rows) {
      results.push(await ingestOneSource({ id: s.id, kind: s.kind as SourceKind, url: s.url, name: s.name }));
    }
    const totals = results.reduce(
      (a, r) => ({ seen: a.seen + r.seen, fresh: a.fresh + r.fresh, failed: a.failed + r.failed }),
      { seen: 0, fresh: 0, failed: 0 }
    );

    if (totals.fresh > 0) triggerEmbed();

    return { results, totals };
  });

export const getIngestionStatus = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async () => {
    const latest = await db
      .select({
        id: ingestRuns.id, startedAt: ingestRuns.startedAt, endedAt: ingestRuns.endedAt,
        itemsSeen: ingestRuns.itemsSeen, itemsNew: ingestRuns.itemsNew,
        itemsFailed: ingestRuns.itemsFailed, error: ingestRuns.error, sourceId: ingestRuns.sourceId,
      })
      .from(ingestRuns)
      .orderBy(desc(ingestRuns.startedAt))
      .limit(10);

    const [totalRow] = await db.select({ c: count() }).from(signals);

    return { latest, totalSignals: totalRow?.c ?? 0 };
  });
