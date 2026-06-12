import { createFileRoute } from "@tanstack/react-router";
import { timingSafeEqual } from "crypto";

function validateKey(request: Request): boolean {
  const key = process.env.INTERNAL_API_KEY;
  if (!key) return false;
  const provided = request.headers.get("x-internal-key") ?? "";
  if (provided.length !== key.length) return false;
  return timingSafeEqual(Buffer.from(provided), Buffer.from(key));
}

export const Route = createFileRoute("/api/internal/synthesize")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!validateKey(request)) {
          return new Response("Unauthorized", { status: 401 });
        }

        const body = await request.json().catch(() => ({})) as {
          action?: "embed" | "cluster" | "analyze";
          limit?: number;
          signal_ids?: string[];
        };

        const workerUrl = process.env.SYNTHESIS_WORKER_URL ?? "http://localhost:8001";
        const headers: Record<string, string> = { "Content-Type": "application/json" };

        try {
          if (body.action === "cluster") {
            const resp = await fetch(`${workerUrl}/cluster`, { method: "POST", headers, body: "{}" });
            if (!resp.ok) throw new Error(`synthesis-worker ${resp.status}`);
            return Response.json(await resp.json());
          }

          if (body.action === "analyze") {
            const resp = await fetch(`${workerUrl}/analyze`, {
              method: "POST",
              headers,
              body: JSON.stringify({ limit: body.limit ?? 50, signal_ids: body.signal_ids ?? [] }),
            });
            if (!resp.ok) throw new Error(`synthesis-worker ${resp.status}`);
            return Response.json(await resp.json());
          }

          // Default: embed
          const resp = await fetch(`${workerUrl}/embed`, {
            method: "POST",
            headers,
            body: JSON.stringify({ signal_ids: body.signal_ids ?? [] }),
          });
          if (!resp.ok) throw new Error(`synthesis-worker ${resp.status}`);
          return Response.json(await resp.json());
        } catch (e: unknown) {
          return Response.json(
            { error: e instanceof Error ? e.message : String(e) },
            { status: 502 }
          );
        }
      },
    },
  },
});
