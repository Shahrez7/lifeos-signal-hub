import { createFileRoute } from "@tanstack/react-router";
import { db } from "@/db/client";
import { agentRuns } from "@/db/schema";
import { desc, eq } from "drizzle-orm";

export const Route = createFileRoute("/api/internal/agent-runs")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const workflow = url.searchParams.get("workflow");
        const limit = Math.min(parseInt(url.searchParams.get("limit") ?? "20", 10), 100);

        const rows = await db
          .select()
          .from(agentRuns)
          .where(workflow ? eq(agentRuns.workflow, workflow) : undefined)
          .orderBy(desc(agentRuns.createdAt))
          .limit(limit);

        return Response.json(rows);
      },
    },
  },
});
