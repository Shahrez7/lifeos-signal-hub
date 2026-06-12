import { createFileRoute } from "@tanstack/react-router";
import { timingSafeEqual } from "crypto";
import { db } from "@/db/client";
import { sources, ingestRuns, signals as signalsTable } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { fetchBySource } from "@/lib/server/adapters.server";
import { contentHash } from "@/lib/server/hash.server";
import type { SourceKind } from "@/lib/contracts/signals";

// Machine-to-machine trigger used by n8n and other automation.
// Protected by x-internal-key header instead of user JWT.
function validateKey(request: Request): boolean {
  const key = process.env.INTERNAL_API_KEY;
  if (!key) return false;
  const provided = request.headers.get("x-internal-key") ?? "";
  if (provided.length !== key.length) return false;
  return timingSafeEqual(Buffer.from(provided), Buffer.from(key));
}

export const Route = createFileRoute("/api/internal/ingest")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!validateKey(request)) {
          return new Response("Unauthorized", { status: 401 });
        }

        const body = await request.json().catch(() => ({})) as { sourceId?: string; action?: string; limit?: number };

        if (body.action === "score") {
          // Delegate to the scoring endpoint to avoid duplicating logic here.
          return Response.json({ message: "Use POST /api/internal/score for scoring" });
        }

        // Fetch enabled sources
        const rows = body.sourceId
          ? await db.select().from(sources).where(and(eq(sources.enabled, true), eq(sources.id, body.sourceId)))
          : await db.select().from(sources).where(eq(sources.enabled, true));

        const results: Array<{ source: string; seen: number; fresh: number; failed: number; error: string | null }> = [];

        const seenSourceKeys = new Set<string>();
        for (const source of rows) {
          const dedupeKey = `${source.kind}:${source.url}`;
          if (seenSourceKeys.has(dedupeKey)) continue;
          seenSourceKeys.add(dedupeKey);
          const startedAt = new Date();
          const [runRow] = await db.insert(ingestRuns).values({ sourceId: source.id, startedAt }).returning({ id: ingestRuns.id });
          const runId = runRow?.id;

          let seen = 0, fresh = 0, failed = 0;
          let error: string | null = null;

          try {
            const items = await fetchBySource(source.kind as SourceKind, source.url);
            seen = items.length;

            if (items.length > 0) {
              const signalRows = items.map((it) => ({
                sourceId:    source.id,
                externalId:  it.external_id ?? null,
                title:       it.title,
                url:         it.url ?? null,
                summaryRaw:  it.summary ?? null,
                category:    (it.category ?? "Uncategorized") as typeof signalsTable.$inferInsert["category"],
                publishedAt: it.published_at ? new Date(it.published_at) : null,
                contentHash: contentHash([it.title, it.url ?? it.external_id]),
                raw:         (it.raw ?? {}) as Record<string, unknown>,
              }));

              const inserted = await db
                .insert(signalsTable)
                .values(signalRows)
                .onConflictDoNothing({ target: signalsTable.contentHash })
                .returning({ id: signalsTable.id });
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
          results.push({ source: source.name, seen, fresh, failed, error });
        }

        const totals = results.reduce(
          (a, r) => ({ seen: a.seen + r.seen, fresh: a.fresh + r.fresh, failed: a.failed + r.failed }),
          { seen: 0, fresh: 0, failed: 0 }
        );

        if (totals.fresh > 0) {
          const workerUrl = process.env.SYNTHESIS_WORKER_URL ?? "http://localhost:8001";
          // Link new signals to market entities (LLM) + rollup; non-blocking.
          // Embedding is orchestrated by n8n to keep one source of truth for scheduling.
          fetch(`${workerUrl}/entities/assign`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ limit: 30, run_rollup: true }),
          }).catch(() => {});
        }

        return Response.json({ results, totals });
      },
    },
  },
});
