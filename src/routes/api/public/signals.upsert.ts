import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "crypto";
import { db } from "@/db/client";
import { sources, signals } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { UpsertSignalsSchema } from "@/lib/contracts/signals";
import { contentHash } from "@/lib/server/hash.server";

export const Route = createFileRoute("/api/public/signals/upsert")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env.LIFEOS_WEBHOOK_SECRET;
        const body = await request.text();

        if (secret) {
          const sig = request.headers.get("x-lifeos-signature");
          const expected = createHmac("sha256", secret).update(body).digest("hex");
          if (!sig || sig.length !== expected.length ||
              !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
            return new Response("Invalid signature", { status: 401 });
          }
        }

        let parsed;
        try {
          parsed = UpsertSignalsSchema.parse(JSON.parse(body));
        } catch (e: unknown) {
          return Response.json({ error: e instanceof Error ? e.message : "Invalid payload" }, { status: 400 });
        }

        const sourceName = parsed.source_name ?? parsed.source_kind;
        const existing = await db
          .select({ id: sources.id })
          .from(sources)
          .where(and(eq(sources.kind, parsed.source_kind), eq(sources.name, sourceName)))
          .limit(1);

        let sourceId = existing[0]?.id;
        if (!sourceId) {
          const [ins] = await db.insert(sources)
            .values({ kind: parsed.source_kind, name: sourceName, url: "external://webhook" })
            .returning({ id: sources.id });
          sourceId = ins?.id;
        }

        const rows = parsed.items.map((it) => ({
          sourceId,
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

        return Response.json({ received: rows.length, inserted: inserted.length });
      },
    },
  },
});
