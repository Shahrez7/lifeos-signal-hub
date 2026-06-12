# Phase 2 — Synthesis Engine

## Goal

Transform the raw signal archive into structured intelligence. Build the full pipeline: embedding generation, semantic clustering, duplicate detection, second-order effect analysis, and the 10-dimension analysis framework. Replace all mock data in the Trends page with real computed clusters.

## Prerequisites

- Phase 1 complete: self-hosted PostgreSQL running, Drizzle ORM wired, LiteLLM proxy operational
- At least ~500 signals ingested (run ingestion sweeps daily for 1–2 weeks, or seed from exported Supabase data)
- Qdrant container running and accessible at `QDRANT_URL`
- An embedding model available via LiteLLM

## Architecture Decisions

### Embedding Model: Gemini text-embedding-004 via LiteLLM

Use `text-embedding-004` (Gemini, 768-dim) via the LiteLLM proxy — same proxy already running from Phase 1. This avoids needing a GPU for embeddings.

**Important:** The existing schema has `signals.embedding vector(1536)`. Gemini `text-embedding-004` produces 768-dim vectors. A schema migration is required to change `vector(1536)` → `vector(768)`. This drops and recreates the IVFFlat index — run with no active writes.

Add `nomic-embed-text` via Ollama as a local fallback (Phase 5 adds Ollama).

### Clustering: BERTopic (Python synthesis-worker)

Use **BERTopic** (wraps HDBSCAN) run as a scheduled Python FastAPI service (`synthesis-worker`).

BERTopic advantages:
- No need to specify `k` (unlike k-means)
- Handles outliers natively
- Produces human-readable cluster labels automatically
- Works well with noisy real-world signal data

The `synthesis-worker` is a new Docker service. n8n triggers it via HTTP after ingestion runs.

### Duplicate Detection: Two-Layer

1. **Exact**: existing `content_hash` column already deduplicates exact title+URL matches
2. **Semantic**: Qdrant cosine similarity search — signals with cosine distance < 0.08 are candidate duplicates. Triggered via a server function after each ingestion run.

### 10-Dimension Analysis: Single LLM Call

The `analyses` table supports 10 dimensions (`analysis_dimension` enum). Do NOT make 10 separate LLM calls per signal — use one structured call returning all 10 dimensions as a JSON object, then UPSERT 10 rows.

The existing `chatJson` function in `ai.server.ts` already supports arbitrary schemas — extend the schema to cover all 10 dimensions.

Dimensions:
`infrastructure`, `enterprise`, `coordination`, `automation`, `economic`, `opportunity`, `strategic`, `risk`, `long_term`, `ecosystem`

### Full-Text Search: Meilisearch

Add **Meilisearch** to Docker Compose. The synthesis-worker indexes signals into Meilisearch after embedding (title, summary, category, published_at as filterable/sortable attributes).

Replace the current client-side JS filter in `src/routes/signals.tsx` with a Meilisearch server function.

## Docker Services (Added in Phase 2)

| Service | Image/Build | Port | Purpose |
|---|---|---|---|
| `synthesis-worker` | Local Python build | 8001 | Embeddings, clustering, analysis |
| `meilisearch` | `getmeili/meilisearch:latest` | 7700 | Full-text search index |

## Task List

### synthesis-worker Service

1. **Create `/services/synthesis-worker/` directory structure:**
   ```
   main.py
   routes/
     embed.py
     cluster.py
     analyze.py
   Dockerfile
   requirements.txt
   ```

2. **Create `main.py`** — FastAPI app, mounts all route blueprints, health endpoint at `/health`.

3. **Create `Dockerfile`** — multi-stage build to keep image size manageable. Base: `python:3.11-slim`. Pin all dependency versions in `requirements.txt`.

4. **Add `synthesis-worker` and `meilisearch` to `/infrastructure/docker-compose.yml`.**

### Embedding Pipeline

5. **Create `routes/embed.py`** — `POST /embed` endpoint:
   - Accepts `{ signal_ids: list[str] }` (batch)
   - Fetches signal title + summary from PostgreSQL (via `asyncpg`)
   - Calls LiteLLM `/v1/embeddings` with `text-embedding-004`
   - Upserts vectors into Qdrant collection `signals`
   - Updates `signals.embedded_at` in PostgreSQL

6. **Initialize Qdrant collection on startup** — synthesis-worker creates the `signals` collection with `size=768`, `distance=Cosine` if it doesn't exist.

7. **Write Drizzle migration** — add `embedded_at timestamptz` and `duplicate_of uuid references signals(id)` columns to `signals` table.

### Clustering Pipeline

8. **Create `routes/cluster.py`** — `POST /cluster` endpoint:
   - Fetches all embedded signal IDs + vectors from Qdrant
   - Runs BERTopic clustering
   - Writes cluster labels and signal memberships to PostgreSQL `clusters` and `cluster_signals` tables
   - Computes momentum by comparing current `signal_count` to previous week's count
   - Guard: skip clustering if fewer than 100 embedded signals exist

9. **Update `clusters` table** — add `description text` column for BERTopic-generated topic description (Drizzle migration).

### Analysis Pipeline

10. **Create `routes/analyze.py`** — `POST /analyze` endpoint:
    - Accepts `{ signal_ids: list[str] }` (batch of up to 50)
    - For each signal: fetches title + summary from PostgreSQL
    - Constructs a single prompt requesting all 10 analysis dimensions
    - Calls LiteLLM, parses JSON response
    - UPSERTs 10 rows into `analyses` table per signal

11. **Add `POST /api/internal/synthesize` route** in TanStack Start (`src/routes/api/internal/synthesize.ts`) — triggers synthesis-worker embedding + analysis for the last N unanalyzed signals. Protected by `requireAuth` + admin check.

### Duplicate Detection

12. **Add duplicate detection to ingestion flow** — after each ingestion run, trigger `POST /embed` on synthesis-worker for new signals, then query Qdrant for nearest neighbors within the 0.08 cosine threshold. Update `signals.duplicate_of` for detected duplicates.

13. **Filter duplicates from read queries** — update `dashboard.functions.ts` and `archive.tsx` server functions to exclude signals where `duplicate_of IS NOT NULL`.

### Meilisearch Integration

14. **Add signal indexing to embed pipeline** — after Qdrant upsert, index the signal into Meilisearch (title, summary, category, published_at, source_id).

15. **Create `src/lib/search.functions.ts`** — server function `searchSignals({ query, category?, limit? })` that queries Meilisearch and returns results with highlighting.

16. **Update `src/routes/signals.tsx`** — replace the client-side filter with `searchSignals` server function. Wire the search input to Meilisearch.

### n8n Workflows

17. **Add n8n workflow: Post-Ingestion Embed** — after each ingestion sweep completes, HTTP node calls `POST /embed` on synthesis-worker for the new signal batch.

18. **Add n8n workflow: Daily Cluster** — runs daily at 02:00. HTTP node calls `POST /cluster`.

19. **Add n8n workflow: Weekly Analysis** — runs every Monday at 03:00. HTTP node calls `POST /analyze` for the top 50 highest-scored, unanalyzed signals.

### Frontend Updates

20. **Update `src/routes/trends.tsx`** — replace mock `trends` array from `src/lib/mock-data.ts` with a real `getClusters` server function in `dashboard.functions.ts` (Drizzle query on `clusters` table with momentum + velocity data).

21. **Add dimension breakdown to signals page** — extend signal detail view to show the 10-dimension analysis breakdown from the `analyses` table.

22. **Add OpenAlex ingestion adapter** — implement `fetchOpenAlex()` in `src/lib/server/adapters.server.ts` to pull from OpenAlex API (`/works?filter=concepts.id:C154945302`).

### Scoring Update

23. **Upgrade to composite scoring v2** — extend `scoreSignals` to use 10-dimension `analyses` rows in the final composite score calculation, replacing the simple 4-dimension formula.

## Files to Create

```
/services/synthesis-worker/main.py
/services/synthesis-worker/routes/embed.py
/services/synthesis-worker/routes/cluster.py
/services/synthesis-worker/routes/analyze.py
/services/synthesis-worker/Dockerfile
/services/synthesis-worker/requirements.txt
src/lib/search.functions.ts
src/routes/api/internal/synthesize.ts
Drizzle migration: embedded_at, duplicate_of on signals
Drizzle migration: description on clusters
```

## Files to Modify

```
/infrastructure/docker-compose.yml    (add synthesis-worker, meilisearch)
src/lib/server/adapters.server.ts     (add OpenAlex)
src/lib/dashboard.functions.ts        (add getClusters, getClusterSignals)
src/lib/score.functions.ts            (composite v2)
src/lib/ingest.functions.ts           (trigger embed after ingest)
src/routes/trends.tsx                 (real cluster data)
src/routes/signals.tsx                (Meilisearch search, duplicate filter)
src/db/schema.ts                      (new columns)
```

## Environment Variables (Added)

```
EMBEDDING_MODEL=text-embedding-004
QDRANT_COLLECTION=signals
MEILISEARCH_URL=http://localhost:7700
MEILISEARCH_MASTER_KEY=<secret>
SYNTHESIS_WORKER_URL=http://localhost:8001
SYNTHESIS_WORKER_SECRET=<shared-secret>
```

## Verification Checklist

- [ ] `POST /embed` runs: `signals.embedded_at` is populated for ingested signals
- [ ] Qdrant collection `signals` has vectors; nearest-neighbor query returns semantically similar results
- [ ] `POST /cluster` runs: `clusters` table has 5–15 rows with meaningful BERTopic labels
- [ ] Meilisearch indexed: search on signals page returns highlighted results
- [ ] Trends page shows real data from `clusters` table (not mock data)
- [ ] 10-dimension analysis rows exist in `analyses` table for top-scored signals
- [ ] Re-ingesting the same content does not create new cluster entries (duplicate detection working)

## Known Risks

1. **BERTopic minimum corpus.** BERTopic is unreliable with fewer than ~200 signals. Add a guard in `cluster.py` that returns early with a message if fewer than 100 embedded signals exist.

2. **Embedding dimension mismatch.** The existing schema uses `vector(1536)`. Gemini `text-embedding-004` returns 768-dim vectors. A schema migration changing `vector(1536)` to `vector(768)` will drop and recreate the IVFFlat index. Run this migration with no active writes.

3. **synthesis-worker Docker image size.** BERTopic has heavy transitive dependencies (transformers, scikit-learn, etc.). The Docker image may be 2–4 GB. Use a multi-stage build and pin versions in `requirements.txt`.

4. **n8n → synthesis-worker connectivity.** n8n and synthesis-worker are on the same Docker network. Use the Docker service name `synthesis-worker:8001` (not `localhost:8001`) for all internal Docker network calls from n8n.

5. **Meilisearch + CF Workers.** Meilisearch is a TCP service. Search queries from TanStack Start run in Node.js context (local dev) or via Cloudflare Hyperdrive proxy (production). Direct calls from CF Workers edge are not possible — ensure search server functions run in the Node.js server context, not edge.
