import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const searchSignals = createServerFn({ method: "POST" })
  .inputValidator((i: { query: string; category?: string; limit?: number }) =>
    z.object({
      query: z.string().max(500),
      category: z.string().optional(),
      limit: z.number().int().min(1).max(100).default(20),
    }).parse(i)
  )
  .handler(async ({ data }) => {
    const qdrantUrl = process.env.QDRANT_URL ?? "http://localhost:6333";
    const litellmUrl = process.env.AI_GATEWAY_URL ?? "http://localhost:4000";
    const litellmKey = process.env.LITELLM_API_KEY ?? "";
    const collection = process.env.QDRANT_COLLECTION ?? "signals";
    const meiliUrl = process.env.MEILISEARCH_URL ?? "http://localhost:7700";
    const meiliKey = process.env.MEILISEARCH_MASTER_KEY ?? "";

    // 1. Try Qdrant semantic search (requires signals to be embedded first)
    try {
      const embedResp = await fetch(`${litellmUrl}/v1/embeddings`, {
        method: "POST",
        headers: { Authorization: `Bearer ${litellmKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model: "text-embedding-3-small", input: [data.query] }),
      });
      if (embedResp.ok) {
        const embedData = await embedResp.json() as { data: Array<{ embedding: number[] }> };
        const vector = embedData.data[0]?.embedding;
        if (vector) {
          const qdrantResp = await fetch(`${qdrantUrl}/collections/${collection}/points/search`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ vector, limit: data.limit, with_payload: false }),
          });
          if (qdrantResp.ok) {
            const qdrantData = await qdrantResp.json() as { result: Array<{ id: string }> };
            const ids = (qdrantData.result ?? []).map((r) => r.id);
            if (ids.length > 0) {
              return { ids, semantic: true, source: "qdrant" as const };
            }
          }
        }
      }
    } catch {
      // fall through to Meilisearch
    }

    // 2. Fall back to Meilisearch full-text search
    try {
      const filter = data.category && data.category !== "All"
        ? `category = "${data.category}"`
        : undefined;
      const meiliResp = await fetch(`${meiliUrl}/indexes/signals/search`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${meiliKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          q: data.query,
          limit: data.limit,
          attributesToRetrieve: ["id"],
          ...(filter ? { filter } : {}),
        }),
      });
      if (meiliResp.ok) {
        const result = await meiliResp.json() as { hits: Array<{ id: string }> };
        return { ids: result.hits.map((h) => h.id), semantic: false, source: "meilisearch" as const };
      }
    } catch {
      // fall through to client-side
    }

    return { ids: [] as string[], semantic: false, source: "client" as const };
  });
