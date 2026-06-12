import { createFileRoute } from "@tanstack/react-router";
import { timingSafeEqual } from "crypto";
import { scoreSignalBatch } from "@/lib/server/score.server";

function validateKey(request: Request): boolean {
  const key = process.env.INTERNAL_API_KEY;
  if (!key) return false;
  const provided = request.headers.get("x-internal-key") ?? "";
  if (provided.length !== key.length) return false;
  return timingSafeEqual(Buffer.from(provided), Buffer.from(key));
}

export const Route = createFileRoute("/api/internal/score")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!validateKey(request)) {
          return new Response("Unauthorized", { status: 401 });
        }
        const body = await request.json().catch(() => ({})) as { limit?: number };
        const limit = Math.min(50, Math.max(1, Number(body.limit) || 20));
        try {
          const result = await scoreSignalBatch(limit);
          return Response.json(result);
        } catch (e: unknown) {
          const message = e instanceof Error ? e.message : String(e);
          console.error("[score]", message);
          return Response.json({ error: message, scored: 0, total: 0 }, { status: 500 });
        }
      },
    },
  },
});
