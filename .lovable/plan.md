# LifeOS Archive — Backend Plan (Phase 1, scoped to Lovable)

## Reality check first

The architecture you described (n8n + Temporal + Qdrant + Ollama + vLLM + RSSHub + Miniflux + Listmonk + Ghost in Docker Compose) is a **self-hosted multi-container polyglot system**. Lovable runs your app on **Cloudflare Workers** — there is no Docker, no long-running Python workers, no GPU, no persistent processes. We physically cannot host n8n, Ollama, or vLLM here.

So the plan splits cleanly in two:

1. **Inside Lovable** — the intelligence layer the dashboard reads from: Postgres schema, ingestion endpoints, scoring, clustering metadata, synthesis triggers, content drafts, archive search, observability. This is what we build now.
2. **Outside Lovable (you self-host later)** — n8n workflows, Qdrant, Ollama/vLLM, RSSHub, Listmonk. They call **into** Lovable via signed webhooks (`/api/public/*`) and read/write the same Postgres. We design every boundary so this swap is drop-in.

This keeps the LifeOS philosophy intact (modular, deterministic contracts, observability, recursive loops) without pretending Workers can run a GPU.

---

## Phase 1 scope (what we ship now)

### 1. Enable Lovable Cloud
Provisions Postgres + auth + storage + server functions. Replaces the current mock data in `src/lib/mock-data.ts`.

### 2. Database schema (Postgres + RLS)

```text
sources           id, kind(arxiv|github|rss|hn|openalex), url, config, enabled, last_run_at
signals           id, external_id, source_id, title, url, summary_raw,
                  category, published_at, ingested_at, content_hash (dedupe),
                  embedding_id (qdrant ref, nullable), raw jsonb
signal_scores    signal_id, scorer, score 0-100, rationale, scored_at
                  (multi-scorer: relevance, novelty, infra, enterprise, agent…)
clusters          id, label, momentum(rising|stable|fading), week_iso,
                  velocity_pct, signal_count, prev_count, centroid jsonb
cluster_signals  cluster_id, signal_id, distance
analyses          signal_id, dimension(infra|enterprise|coordination|
                  automation|economic|opportunity|strategic|risk|long_term),
                  body, model, created_at
content_items     id, type(newsletter|linkedin|article), title, status
                  (pending|generating|ready|published), body_md, body_html,
                  meta jsonb, week_iso, updated_at, published_at
content_sources   content_id, signal_id, weight   (provenance / auditability)
agent_runs        id, workflow, step, status, input jsonb, output jsonb,
                  parent_run_id, latency_ms, model, cost_usd, created_at
                  (this IS the observability + debate-loop audit trail)
ingest_runs       id, source_id, started_at, ended_at, items_seen,
                  items_new, items_failed, error
user_roles        user_id, role(admin|operator|viewer)   — separate table, has_role() SECURITY DEFINER
```

RLS: viewers read published content + signals; operators read everything; admins write. `agent_runs` and `ingest_runs` admin-only.

### 3. Ingestion (server functions, Worker-safe)

In-Worker adapters for sources that are pure HTTP/XML (no Node-only deps):
- **arXiv** — Atom feed query
- **GitHub trending** — REST search by stars + recency
- **RSS** — generic RSS/Atom fetcher (XML parse, no `feedparser`)
- **OpenAlex** — REST
- **HackerNews** — Firebase REST

Triggered by:
- `/api/public/ingest/run` (signed) — for external schedulers / n8n
- Operator "Run Sweep" button → server fn
- Cron via stable URL `project--{id}.lovable.app/api/public/ingest/run`

Each run writes an `ingest_runs` row. Items are deduped by `content_hash` (sha256 of normalized title+url).

What we **don't** do in-Worker: gitingest, scraping behind logins, anything spawning subprocesses. Those become n8n nodes calling our `/api/public/signals/upsert` webhook.

### 4. Scoring + synthesis (Lovable AI Gateway)

Use `LOVABLE_API_KEY` → Lovable AI Gateway (no extra setup, gives us GPT/Claude/Gemini). Concrete pipeline per signal:

```text
ingest → normalize → dedupe → enqueue
  → score(relevance, novelty, infra, enterprise, agent) [parallel LLM calls, cached]
  → write signal_scores rows
  → if max(score) ≥ threshold:
       run analysis prompts (10 LifeOS dimensions) → analyses rows
  → embed(title+summary) → store vector ref (Phase-1: pgvector; Phase-2: Qdrant)
```

Use **pgvector** in-Postgres for Phase 1 — gives semantic search and clustering today, swappable for Qdrant later by pointing the `embedding_id` reference at an external store.

Clustering: weekly job groups signals by cosine similarity (HDBSCAN-ish via simple agglomerative in JS, ≤500 signals/week is trivial), labels via LLM, computes momentum vs prior week → writes `clusters` + `cluster_signals`.

### 5. Content engine

Three generators (newsletter / linkedin thread / article), each a server function that:
1. Pulls top-N signals + clusters for the active `week_iso`.
2. Runs the structured prompt template (sections per your spec).
3. Streams tokens into `content_items.body_md` (status `generating` → `ready`).
4. Records every prompt/response in `agent_runs` for auditability.

Optional adapters (later, off by default):
- Listmonk push (HTTP API)
- Ghost push (Admin API)
- LinkedIn (manual copy — no auto-publish API without app review)

### 6. LifeOS debate loop (lightweight v1)

For any content generation we run **proposal → critique → arbiter** as 3 sequential LLM calls, each row in `agent_runs` with `parent_run_id` linking the chain. This is the seed for Phase 4's full supervisor/debate/verification graph — same table, just more node types.

### 7. Wire the existing UI to real data

Replace `mock-data.ts` consumption in `Dashboard / Signals / Trends / Content / Archive` with TanStack Query calling the new server functions. Add:
- Auth (login page, `_authenticated` layout for admin/operator routes)
- "Run Sweep" + "Generate Newsletter" buttons → server fns
- Live status pill in topbar reads `ingest_runs` + `agent_runs`
- Archive page gets real full-text search (Postgres `tsvector` Phase 1; Meilisearch later)

### 8. Observability

`agent_runs` + `ingest_runs` are the audit log. Add an `/ops` route (admin-only) showing: runs/min, failure rate, p95 latency, token spend per workflow. This is the hook for Grafana later — schema is stable.

---

## External-stack integration contract (so future you can plug n8n in cleanly)

Every public webhook lives under `/api/public/*` with HMAC signature verification (`X-LifeOS-Signature`, shared secret in Lovable Cloud secrets):

```text
POST /api/public/signals/upsert     n8n / RSSHub / Gitingest push raw items
POST /api/public/ingest/run         scheduler trigger
POST /api/public/embeddings/upsert  external embedder writes vector refs
POST /api/public/content/publish    Listmonk/Ghost confirms send
GET  /api/public/health             liveness + last_ingest timestamp
```

Documented JSON contracts (Zod schemas in `src/lib/contracts/`) shared between Lovable and the future Docker stack.

---

## What is explicitly NOT in this phase

- n8n / Temporal / RSSHub / Miniflux / Ollama / vLLM / Qdrant / Listmonk / Ghost / MJML — out of Lovable runtime. Webhook contracts ready for them.
- Multi-agent CrewAI/LangGraph orchestration — replaced by the lightweight 3-step debate loop. Same audit table, upgrade path is additive.
- GPU inference — use Lovable AI Gateway for all LLM + embedding calls now.

---

## Technical details

- **Runtime constraints**: Cloudflare Workers + nodejs_compat. No `child_process`, no native binaries, no long jobs (>30s = split into queued runs in `agent_runs` with `status=pending`).
- **DB**: Lovable Cloud Postgres + pgvector extension (migration). RLS on every table. Roles via separate `user_roles` table + `has_role()` SECURITY DEFINER.
- **Server fns**: `src/lib/{ingest,score,cluster,synth,content}.functions.ts` + `.server.ts` helpers. `requireSupabaseAuth` middleware on operator/admin fns.
- **Public routes**: `src/routes/api/public/*.ts` with HMAC verify + Zod validation.
- **AI**: Lovable AI Gateway (`LOVABLE_API_KEY`). Default models: `google/gemini-2.5-flash` for scoring (cheap, fast), `openai/gpt-5` or `anthropic/claude-sonnet-4` for synthesis. Configurable per workflow in a `model_routes` table.
- **Embeddings**: Lovable AI Gateway embeddings → pgvector (1536 dim).
- **Scheduling**: external cron pings `/api/public/ingest/run` (Workers have no cron; document the stable URL + show it in `/ops`).
- **Frontend data**: TanStack Query, `useServerFn`, no protected fns in public route loaders.

---

## Build order (one PR-sized step at a time so you can review)

1. Enable Lovable Cloud + auth + `user_roles` + login + `_authenticated` layout.
2. Migrations: signals/sources/scores/clusters/analyses/content/agent_runs/ingest_runs + pgvector + RLS.
3. Ingestion adapters (arXiv, GitHub, RSS, HN, OpenAlex) + dedupe + `ingest_runs`.
4. Scoring + analysis pipeline + embeddings → pgvector.
5. Weekly clustering + momentum job (manual trigger button + webhook).
6. Content generators (newsletter/linkedin/article) with debate loop + provenance.
7. Replace mock data in all 5 routes; add Run Sweep / Generate buttons + `/ops` route.
8. Public webhook contracts + HMAC + Zod schemas + docs page for the external stack.

I'd recommend approving this plan and then doing **step 1+2 together**, then pausing so you can sanity-check the schema before we build pipelines on top.