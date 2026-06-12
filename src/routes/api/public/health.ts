import { createFileRoute } from "@tanstack/react-router";
import { db } from "@/db/client";
import { ingestRuns } from "@/db/schema";
import { desc } from "drizzle-orm";

export const Route = createFileRoute("/api/public/health")({
  server: {
    handlers: {
      GET: async () => {
        const rows = await db
          .select({ startedAt: ingestRuns.startedAt, itemsNew: ingestRuns.itemsNew })
          .from(ingestRuns)
          .orderBy(desc(ingestRuns.startedAt))
          .limit(1);
        return Response.json({
          status: "ok",
          last_ingest: rows[0]?.startedAt ?? null,
          last_items_new: rows[0]?.itemsNew ?? 0,
        });
      },
    },
  },
});
