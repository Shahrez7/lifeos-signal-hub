# Go live: real signals (no demo data)

Production should use **live ingestion** from the internal engine, not `seed-client-demo.mjs`.

## One-time on VPS

```bash
cd ~/LifeOS
git pull origin main

# 1. Remove demo/test signals, clusters, reports
node scripts/purge-demo-data.mjs --confirm

# 2. Ingest from arXiv, RSS, GitHub, HN, OpenAlex
node scripts/run-ingest.mjs

# 3. Confirm in DB
# SELECT COUNT(*) FROM signals WHERE duplicate_of IS NULL;
```

## What must be running

| Service | Port | Check |
|---------|------|--------|
| `lifeos-web` (PM2) | 3001 | https://lifeoscore.ai |
| `lifeos-engine` (PM2) | **3002** | `curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3002/` |
| Qdrant + Meilisearch | 6333 / 7700 | `curl -s http://127.0.0.1:6333/` and `curl -s http://127.0.0.1:7700/health` |
| Synthesis worker | 8001 | `curl -s http://127.0.0.1:8001/health` → `{"status":"ok"}` |
| n8n (optional) | 5678 | Hourly workflow → engine **3002**, not 3000 |

### Synthesis worker on VPS (PM2 Postgres on 5433)

On Linux VPS, `host.docker.internal` often **times out**. Prefer **`--network host`** so the container uses the same `127.0.0.1` URLs as PM2 (Postgres :5433, LiteLLM :4000, Qdrant :6333, Meili :7700).

```bash
cd ~/LifeOS/infrastructure
docker compose up -d qdrant meilisearch   # if not already running

cd ~/LifeOS
git pull origin main
docker build -t infrastructure-synthesis-worker -f services/synthesis-worker/Dockerfile services/synthesis-worker

docker rm -f lifeos-synthesis 2>/dev/null || true

docker run -d --name lifeos-synthesis \
  --network host \
  -e DATABASE_URL="$(grep '^DATABASE_URL=' .env | cut -d= -f2-)" \
  -e AI_GATEWAY_URL=http://127.0.0.1:4000 \
  -e LITELLM_API_KEY="$(grep '^LITELLM_API_KEY=' .env | cut -d= -f2-)" \
  -e QDRANT_URL=http://127.0.0.1:6333 \
  -e MEILISEARCH_URL=http://127.0.0.1:7700 \
  -e MEILISEARCH_MASTER_KEY="${MEILISEARCH_MASTER_KEY:-lifeos-meilisearch-dev}" \
  infrastructure-synthesis-worker

sleep 15
curl -s http://127.0.0.1:8001/health
docker logs --tail 15 lifeos-synthesis
```

`/health` should show `"vector_index":"ready"` and logs `[startup] Qdrant ok` / `Meilisearch ok`. If you see `unavailable`, Qdrant/Meili are not listening on the host ports.

Fallback (bridge network): use the Docker bridge gateway IP instead of `host.docker.internal`, e.g. `172.17.0.1:6333` (run `ip -4 addr show docker0` on the host).

Add to `.env` and restart the engine:

```bash
echo 'SYNTHESIS_WORKER_URL=http://127.0.0.1:8001' >> .env   # if missing
pm2 restart lifeos-engine --update-env
```

**Embed 500:** pass `DATABASE_URL` via `source .env` (quoted values break `grep | cut`). Embeddings use **OpenAI** `text-embedding-3-small` (1536-dim) via LiteLLM — only `OPENAI_API_KEY` is required. After changing embedding provider/dim, recreate Qdrant:

```bash
curl -s -X DELETE http://127.0.0.1:6333/collections/signals
docker compose -f infrastructure/docker-compose.yml --env-file .env up -d litellm --force-recreate
# restart lifeos-synthesis (EMBEDDING_DIM=1536), wait for vector_index ready
```

Root `.env` must include:

- `DATABASE_URL` (shared with `apps/web/.env.local`)
- `INTERNAL_API_KEY`
- `SYNTHESIS_WORKER_URL=http://127.0.0.1:8001`

## n8n (hourly ingest on VPS — replaces GitHub cron)

```bash
cd ~/LifeOS
git pull origin main
chmod +x scripts/setup-n8n-vps.sh
bash scripts/setup-n8n-vps.sh
```

The script generates `N8N_*` secrets if missing, starts n8n on port **5678**, imports and activates **LifeOS — Scheduled Ingestion**, and runs a test ingest + embed. Disable **Hourly ingest (VPS)** in GitHub Actions (workflow cron is already removed on `main`).

## Demo seed (disabled on production)

- **Do not** run `scripts/seed-client-demo.mjs` on production.
- GitHub workflow **Seed client demo data** was removed; use a separate staging database if you need demos.

## Database migrations (VPS)

Product deploy runs `db:migrate:product` only. The **engine** also needs intelligence schema:

```bash
npm run db:migrate:engine-schema
```

If ingest fails with `entity_assigned_at` in the error, run the quick fix:

```bash
npm run db:migrate:signals-ingest
```

## Fix feed display (after first ingest)

On VPS:

```bash
cd ~/LifeOS
git pull origin main
npm run db:clean-summaries
npm run db:dedupe-sources
npm run build -w @lifeos/web
pm2 restart lifeos-web
```

## Scoring (Confidence %)

Requires LiteLLM on port 4000:

```bash
cd ~/LifeOS
docker compose -f infrastructure/docker-compose.yml --env-file .env up -d litellm
# .env needs AI_GATEWAY_URL=http://127.0.0.1:4000 and LITELLM_API_KEY
pm2 restart lifeos-engine --update-env
node scripts/run-ingest.mjs
```

## Hourly ingest

- **GitHub:** workflow `Hourly ingest (VPS)` runs every hour (enable in Actions).
- **n8n:** import `infrastructure/n8n/workflows/ingestion-schedule.json`, set `INTERNAL_API_KEY`, activate.

## After ingest

- **Feed / public feed** — show real rows automatically (same Postgres).
- **Operator actions** — require synthesis/analyze pipeline on new signal IDs.
- **Trends** — run clustering workflow (internal dashboard or daily n8n job) once you have enough embedded signals.
