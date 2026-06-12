# Entity trends (market companies & products)

This document reflects **implemented code** paths; see also [`services/synthesis-worker/routes/entities.py`](../services/synthesis-worker/routes/entities.py) and migration [`drizzle/0009_entity_trends.sql`](../drizzle/0009_entity_trends.sql).

## Goals

1. Signals are linked to discovered **entities** (`entity_nodes`): companies, products, frameworks, models, etc.
2. Linking is **LLM-mediated** (`POST /entities/assign`): reuse an existing node when identifiers match retrieval candidates; otherwise insert a row with **`kind`** and **`normalized_key`** for dedupe.
3. Semantic **theme clusters** (`POST /cluster` in [`routes/cluster.py`](../services/synthesis-worker/routes/cluster.py)) stay independent.
4. The product app (**`/app/trends`**) exposes **two tabs**: theme clusters vs **Companies & products**; `/app/trends/entities/[id]` shows signals, rollup text, weekly volume chart.
5. The **internal dashboard** mirrors the same split at **`/trends`**: **`?tab=themes`** vs **`?tab=entities`**, and entity drill-down at **`/trends/entities/$entityId`** (server fns **`getEntityTrendsRanking`** / **`getEntityTrendDetail`**).

## Schema

| Object | Purpose |
|--------|---------|
| **`entity_nodes.normalized_key`** | Canonical lowercase match key (`UNIQUE`); display name stays in **`name`** |
| **`entity_aliases`** | Alternate normalized strings pointing at one entity |
| **`signal_entity_memberships`** | **`UNIQUE(signal_id, entity_id, role)`** — ties signals to entities with **`confidence`** optional |
| **`entity_week_stats`** | **`entity_id × week_iso`** counts + avg composite **`lifeos-v1`** score when present |
| **`entity_rollups`** | **`entity_id × week_iso`** LLM **`summary_md`** (operator narrative) |
| **`signals.entity_assigned_at`** | When assignment ran (even if no links); skips backlog on rerun |

Bootstrap: **`system_config.entity_assignment_enabled`** (`true` by default migration insert).

## API (synthesis-worker)

- **`POST /entities/assign`** — `{ "signal_ids": [] optional, "limit": 20, "run_rollup": true }`  
  Processes unassigned backlog (`entity_assigned_at IS NULL`) or explicit IDs. Optionally runs rollup for touched entities.
- **`POST /entities/rollup`** — `{ "entity_ids": [] optional, "week_iso": "YYYY-Www" optional, "refresh_stats_weeks": 52, "generate_summaries": true }`  
  Rebuilds **`entity_week_stats`** from memberships and upserts **`entity_rollups`** for the focus ISO week.

Env: **`ENTITY_ASSIGN_MODEL`**, **`ENTITY_ROLLUP_MODEL`** (default to **`CLUSTER_MODEL`** / **`gpt-4o-mini`**).

### Relationship to **`POST /ecosystem/update`**

The ecosystem route ([`routes/ecosystem.py`](../services/synthesis-worker/routes/ecosystem.py)) still inserts **triple** graphs (`entity_edges`). Assignment uses **membership** as the authoritative join for Trends UI; both share **`entity_nodes`** and **`normalized_key`**.

## Orchestration

- Internal ingest (**[`src/routes/api/internal/ingest.ts`](../src/routes/api/internal/ingest.ts)**) asynchronously calls **`POST /entities/assign`** when **`totals.fresh > 0`** (after embed ping). Increase **`limit`** in code or invoke rollup manually after large backfills.
- Temporal / n8n can call the same endpoints on a cadence.

## Product UI

- [`apps/web/src/app/app/trends/page.tsx`](../apps/web/src/app/app/trends/page.tsx) tabs.
- Detail: [`apps/web/src/app/app/trends/entities/[id]/page.tsx`](../apps/web/src/app/app/trends/entities/[id]/page.tsx).
- Weekly chart component: **`EntityWeekChart`** ( **`recharts`** ) — shared styling pattern from internal **`src/components/EntityWeekChart.tsx`**.

## Internal dashboard UI

- [`src/routes/trends.tsx`](../src/routes/trends.tsx) — clusters + **`Link`** tabs to **`tab=themes` / `tab=entities`**; cluster cards/bubbles use **`search={{ tab: 'themes', cluster: id }}`** for highlight.
- [`src/routes/trends.entities.$entityId.tsx`](../src/routes/trends.entities.$entityId.tsx) — rollup, weekly chart, linked signals (URLs open external).
- [`src/lib/dashboard.functions.ts`](../src/lib/dashboard.functions.ts) — **`getEntityTrendsRanking`**, **`getEntityTrendDetail`**.

Migration runbook (local):

```bash
npm run db:migrate:entity-trends
```

## Operational caveats

- Assign cost scales with backlog × LLM latency; backlog drains **`limit`** calls per ingest.
- **`normalized_key`** collisions route to reuse; stray duplicates need manual merge tooling (future).
