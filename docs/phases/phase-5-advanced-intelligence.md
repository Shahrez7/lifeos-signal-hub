# Phase 5 — Advanced Intelligence

## Goal

Transition from reactive content generation to proactive autonomous intelligence. Implement: trend emergence prediction (signal-before-the-signal), contradiction detection, narrative tracking, ecosystem graph, startup opportunity extraction, and full autonomous operation via Temporal as the workflow engine.

## Prerequisites

- Phase 4 complete: debate loop operational, LangGraph installed
- At least 6 months of signal history in the DB (required for meaningful trend prediction)
- Temporal server running in Docker (added in this phase)
- Sufficient RAM for expanded Docker stack (~8GB minimum, 16GB recommended)

## Architecture Decisions

### Temporal Replaces n8n for Complex Workflows

**Temporal** replaces n8n for multi-step, long-running workflows. n8n continues handling simple scheduled HTTP calls and webhooks.

Reasons for Temporal:
- Workflows are code (Python `temporalio` SDK) — better for complex conditional logic
- Durable execution: workflows survive service restarts and network failures
- Full execution history with replay capability — critical for autonomous agents
- Native support for retries, timeouts, signals, and queries

Use **Temporal PostgreSQL backend** (not Cassandra) to reduce RAM footprint — Temporal can share the existing PostgreSQL instance with a separate `temporal` schema.

### Trend Prediction: Two-Layer

1. **Statistical layer**: compute rolling signal velocity per cluster. Apply ARIMA (or SES as fallback for series < 30 data points) to project 2-week-ahead cluster growth. Flag clusters where projected growth exceeds 2 standard deviations above historical mean.

2. **LLM layer**: for flagged clusters, run an analysis agent that generates a "pre-signal" narrative: "This cluster is likely to produce a major development because..."

The statistical layer is deterministic and cheap. The LLM layer adds qualitative narrative.

Python library: `statsmodels` for ARIMA/SES.

### Contradiction Detection

For each new signal batch, extract factual claims via LLM → embed claims → Qdrant similarity search for contradicting claims → negation/contradiction classifier → write to `contradictions` table.

Claim embeddings stored in a separate Qdrant collection (`claims`) tagged with `type: claim`.

### Ecosystem Graph: Apache AGE

Use **Apache AGE** (PostgreSQL extension for graph queries using Cypher syntax) to model the AI ecosystem as a property graph.

- **Nodes**: organizations (Anthropic, OpenAI, Mistral), models, frameworks, benchmarks, papers
- **Edges**: influences, competes_with, builds_on, funded_by, acquired_by, released

Populated automatically from ingested signals via an entity extraction agent.

Fallback: if Apache AGE proves unstable, use a `entity_relationships` join table with PostgreSQL recursive CTEs for simpler graph traversal.

### Local LLM: Ollama (Cost Reduction)

Add Ollama to Docker Compose with Llama 3.1 8B (CPU) or Llama 3 70B (GPU). Route high-frequency, low-stakes tasks (duplicate detection reasoning, claim extraction, entity extraction) to Ollama via LiteLLM. Reserve Gemini/Claude for high-stakes generation and debate.

Update LiteLLM config to add Ollama routes with routing rules based on task type.

### Autonomous Mode: Hard Guardrails

`autonomous_mode = true` enables fully automatic weekly operation including publication. Hard requirements before auto-publish:
- Debate score ≥ 90
- Factual accuracy sub-score ≥ 95
- Kill switch: single API call (`POST /system/autonomous/disable`) halts autonomous mode and cancels pending Temporal workflows

Default: `autonomous_mode = false`.

## Docker Services (Added in Phase 5)

| Service | Image | Port | Purpose |
|---|---|---|---|
| `temporal` | `temporalio/auto-setup:latest` | 7233 | Workflow engine (gRPC) |
| `temporal-ui` | `temporalio/ui:latest` | 8233 | Temporal web UI |
| `temporal-worker` | Local Python build | — | Temporal workflow/activity worker |
| `ollama` | `ollama/ollama:latest` | 11434 | Local LLM inference |
| `open-webui` | `ghcr.io/open-webui/open-webui` | 3001 | Operator chat + RAG interface |

## Task List

### Temporal Infrastructure

1. **Add Temporal, Temporal UI, and temporal-worker to `/infrastructure/docker-compose.yml`.**

2. **Configure Temporal to use PostgreSQL backend** — `temporalio/auto-setup` supports `POSTGRES_*` env vars to use an existing PostgreSQL instance with a separate schema (`temporal`).

3. **Create `/services/temporal-worker/` service directory:**
   ```
   workflows/
     weekly_intelligence.py
     trend_prediction.py
     opportunity_extraction.py
   activities/
     ingest.py
     embed.py
     cluster.py
     analyze.py
     generate.py
     debate.py
     publish.py
   worker.py
   Dockerfile
   requirements.txt
   ```

4. **Implement `WeeklyIntelligenceWorkflow`** in `workflows/weekly_intelligence.py`:
   - Temporal cron workflow scheduled every Monday at 06:00
   - Sequence: ingest → embed → cluster → analyze (top 50 signals) → generate (newsletter, posts, article) → debate → review gate → publish
   - Review gate: if `autonomous_mode=false`, workflow pauses and sends notification; resumes when operator approves via Temporal signal
   - Records full execution timeline in `agent_runs` table

5. **Implement activity functions** in `activities/` — thin wrappers that call the synthesis-worker HTTP endpoints. Each activity has configured retry policies (max 3 attempts, exponential backoff).

6. **Use Temporal workflow versioning** — wrap all workflow logic in `workflow.get_version()` from day 1 to enable safe upgrades without breaking in-flight workflows.

### Ecosystem Graph

7. **Add Apache AGE extension to PostgreSQL init.sql** — `CREATE EXTENSION IF NOT EXISTS age;`. Create `lifeos_graph` property graph with vertex labels: `Organization`, `Model`, `Framework`, `Benchmark`, `Paper`.

8. **Create `/services/synthesis-worker/routes/ecosystem.py`** — endpoints:
   - `POST /ecosystem/update` — process a batch of signals for entity extraction
   - `GET /ecosystem/query` — execute a Cypher query, return graph data as JSON
   - `GET /ecosystem/neighbors/{entity}` — return entity neighborhood (depth 2)

9. **Create entity extraction agent** in synthesis-worker — LangGraph node that processes signals and extracts graph triples `(subject, predicate, object)` via structured LLM call. Writes to Apache AGE via `cypher()` SQL function.

10. **Create `src/routes/ecosystem.tsx`** — force-directed graph visualization using `react-force-graph`. Nodes colored by type, edges labeled by relationship. Search input to find entities. Filters by relationship type.

11. **Add Ecosystem nav item** to `src/components/layout/AppShell.tsx`.

### Contradiction Detection

12. **Create `/services/synthesis-worker/contradiction_detector.py`** — for each new signal batch:
    - Extract factual claims via LLM (structured output)
    - Embed claims → upsert into Qdrant `claims` collection
    - Search for semantically similar claims with opposing sentiment
    - Score contradiction probability (0–1.0)
    - Write to `contradictions` table if probability > `CONTRADICTION_THRESHOLD`

13. **Create Qdrant `claims` collection** on synthesis-worker startup (size=768, Cosine distance).

14. **Add contradiction count to signal detail view** — show "X contradictions found" with links to contradicting signals.

### Trend Emergence Prediction

15. **Create `/services/synthesis-worker/trend_predictor.py`**:
    - Queries `cluster_history` for weekly signal count time series per cluster
    - Applies ARIMA (if ≥ 30 data points) or SES (fallback) to project 2-week growth
    - Flags clusters where projected growth > 2σ above mean
    - Calls LiteLLM to generate "pre-signal" narrative for flagged clusters
    - Writes predictions to `cluster_predictions` table

16. **Add `cluster_history` table** (Drizzle migration): `cluster_id`, `week_iso`, `signal_count`, `avg_score`, `top_keywords jsonb`.

17. **Add weekly cluster snapshot job** — n8n workflow (or Temporal activity) that writes a row to `cluster_history` every Monday for each active cluster.

18. **Add predictive sparklines to Trends page** — update `src/routes/trends.tsx` to show historical sparkline charts per cluster using `cluster_history` data, plus a prediction indicator for flagged pre-trending clusters.

19. **Add predictive alerts** — n8n workflow checks `cluster_predictions` daily. If confidence > threshold, sends Slack webhook or email notification to operator with the pre-signal narrative.

### Narrative Tracking

20. **Create `/services/synthesis-worker/narrative_tracker.py`**:
    - Groups signals over time by semantic theme (Qdrant time-filtered queries)
    - Detects narrative shifts: "The discourse around X shifted from A to B between week W1 and W2"
    - Stores narratives in `narratives` table: `theme`, `start_week`, `end_week`, `shift_description`, `signal_count`

### Startup Opportunity Extraction

21. **Create `/services/synthesis-worker/opportunity_agent.py`** — LangGraph graph:
    ```
    SignalReviewAgent → GapAnalysisAgent → OpportunityFormulatorAgent → ValidatorAgent → OpportunityFinalizer
    ```
    Output: structured opportunity brief with `technology`, `market_size_estimate`, `key_risks`, `comparable_companies`.

22. **Create `opportunities` Drizzle table** and a corresponding frontend page `src/routes/opportunities.tsx`.

23. **Add Opportunities nav item** to `src/components/layout/AppShell.tsx`.

### Local LLM

24. **Add Ollama to `/infrastructure/docker-compose.yml`.**
    - CPU-only: `ollama/ollama:latest` with `llama3.1:8b` model
    - GPU: add `deploy.resources.reservations.devices` for GPU passthrough (NVIDIA Container Toolkit required)

25. **Add `open-webui` to docker-compose.yml.** Connect to Ollama and LiteLLM proxy. Port 3001. Provides operator-facing RAG chat interface over the signal corpus.

26. **Update `/infrastructure/litellm/config.yaml`** — add Ollama routes with routing rules:
    - Low-priority tasks → `ollama/llama3.1:8b`
    - Generation/debate → `google/gemini-2.5-pro` or `google/gemini-2.5-flash`

### Autonomous Mode

27. **Add `system_config` Drizzle table**: `key`, `value`, `updated_at`. Pre-seed with `autonomous_mode = false`.

28. **Add `POST /system/autonomous/enable` and `/disable` server functions** — protected by admin role. Disable endpoint also cancels all pending Temporal workflows via the Temporal client.

29. **Update `WeeklyIntelligenceWorkflow`** — check `system_config.autonomous_mode` at the review gate step. If enabled and scores meet guardrails, auto-publish. If disabled, emit a Temporal signal wait.

### Database Schema (Phase 5 Migrations)

30. **Create Drizzle migrations** for all new tables:
    - `contradictions`: `signal_id`, `contradicts_signal_id`, `claim_text`, `probability`
    - `cluster_predictions`: `cluster_id`, `week_iso`, `projected_growth`, `confidence`, `narrative_text`
    - `narratives`: `theme`, `start_week`, `end_week`, `shift_description`, `signal_count`
    - `opportunities`: `title`, `technology`, `market_size_estimate`, `key_risks`, `comparable_companies`, `source_signal_ids`, `week_iso`
    - `cluster_history`: `cluster_id`, `week_iso`, `signal_count`, `avg_score`, `top_keywords`
    - `system_config`: `key`, `value`, `updated_at`
    - `entity_nodes` + `entity_edges`: AGE graph shadow tables for application-level queries

### Temporal Monitoring

31. **Add Temporal workflow status to dashboard** — surface active Temporal workflow runs (via Temporal client `list_workflows`) in a panel on the dashboard or as a dedicated section on the Agents page.

## Files to Create

```
/services/temporal-worker/workflows/weekly_intelligence.py
/services/temporal-worker/workflows/trend_prediction.py
/services/temporal-worker/workflows/opportunity_extraction.py
/services/temporal-worker/activities/ingest.py
/services/temporal-worker/activities/embed.py
/services/temporal-worker/activities/cluster.py
/services/temporal-worker/activities/analyze.py
/services/temporal-worker/activities/generate.py
/services/temporal-worker/activities/debate.py
/services/temporal-worker/activities/publish.py
/services/temporal-worker/worker.py
/services/temporal-worker/Dockerfile
/services/temporal-worker/requirements.txt
/services/synthesis-worker/routes/ecosystem.py
/services/synthesis-worker/contradiction_detector.py
/services/synthesis-worker/trend_predictor.py
/services/synthesis-worker/narrative_tracker.py
/services/synthesis-worker/opportunity_agent.py
src/routes/ecosystem.tsx
src/routes/opportunities.tsx
Drizzle migrations: 7 new tables
```

## Files to Modify

```
/infrastructure/docker-compose.yml            (add temporal, temporal-ui, temporal-worker, ollama, open-webui)
/infrastructure/postgres/init.sql             (add Apache AGE extension)
/infrastructure/litellm/config.yaml           (add Ollama routes)
src/routes/trends.tsx                         (sparklines, prediction indicators)
src/components/layout/AppShell.tsx            (Ecosystem, Opportunities nav items)
src/lib/dashboard.functions.ts                (Temporal workflow status)
src/db/schema.ts                              (7 new tables)
```

## Environment Variables (Added)

```
TEMPORAL_SERVER=localhost:7233
TEMPORAL_NAMESPACE=lifeos
TEMPORAL_TASK_QUEUE=lifeos-main
OLLAMA_URL=http://ollama:11434
OLLAMA_MODEL=llama3.1:8b
AUTONOMOUS_MODE=false
CONTRADICTION_THRESHOLD=0.85
TREND_PREDICTION_SIGMA=2.0
OPEN_WEBUI_SECRET=<secret>
```

## Verification Checklist

- [ ] `WeeklyIntelligenceWorkflow` runs end-to-end in Temporal, visible in Temporal UI with all activity steps
- [ ] Ecosystem graph populated: Cypher query returns entity neighborhood for "Anthropic"
- [ ] `cluster_predictions` table has predictions for at least 2 rising clusters
- [ ] `contradictions` table has flagged contradictions from the signal corpus
- [ ] `opportunities` table has at least 3 structured opportunity briefs
- [ ] Open WebUI accessible at `:3001`, RAG queries return results from Qdrant signal corpus
- [ ] `autonomous_mode=true` runs a full weekly cycle without manual intervention
- [ ] Kill switch: `POST /system/autonomous/disable` halts autonomous mode and cancels pending workflows

## Known Risks

1. **Temporal RAM.** Temporal server requires ~1GB RAM minimum. Using PostgreSQL as the Temporal backend (instead of Cassandra) significantly reduces this. Configure via `TEMPORAL_BROADCAST_ADDRESS` and `POSTGRES_*` env vars in `temporalio/auto-setup`.

2. **Apache AGE maturity.** Apache AGE is a PostgreSQL extension for Cypher queries but is less mature than Neo4j or Memgraph. Test graph query performance with 10k+ entity nodes before committing. Fallback: `entity_relationships` join table + recursive CTEs.

3. **Ollama GPU passthrough in Docker.** NVIDIA GPU passthrough requires the NVIDIA Container Toolkit and the `--gpus all` Docker flag. On CPU-only development machines, Ollama runs but is too slow for large models. Use Gemini/Claude API for development; use Ollama on the production server with GPU.

4. **ARIMA on short time series.** ARIMA requires stationary time series with ≥ 30 data points for reliable forecasting. With weekly cluster data, 6 months = 26 data points — borderline. Use SES fallback (`statsmodels.tsa.holtwinters.SimpleExpSmoothing`) when fewer than 30 data points exist.

5. **Autonomous mode publish safety.** Implementing `autonomous_mode=true` effectively publishes content without human review. Ensure the kill switch is tested and working before enabling. Implement a dry-run mode (`autonomous_mode=dry_run`) that goes through all steps but writes `status: ready` instead of `published`.

6. **Temporal workflow versioning.** If a Temporal workflow definition changes while a run is in-flight, Temporal may fail to replay the history. Use `workflow.get_version()` from day 1 on all workflows to ensure safe upgrades.

---

## Full Monorepo Structure (Phase 5 Target)

```
/apps/
  web/                ← TanStack Start frontend (migrated from src/)
  api/                ← Optional standalone Node.js API

/services/
  synthesis-worker/   ← Python FastAPI (Phases 2–5)
  temporal-worker/    ← Python Temporal worker (Phase 5)

/packages/
  prompts/            ← Versioned prompt templates
  templates/          ← MJML email templates
  schemas/            ← Shared Zod/Pydantic contracts

/infrastructure/
  docker-compose.yml
  postgres/
  litellm/
  n8n/

/docs/
  phases/             ← This directory
  decision-records/   ← ADRs from debate loops
  architecture/       ← System diagrams
```

## Cloudflare Workers / Self-Hosted Tension (All Phases)

CF Workers cannot open TCP connections to self-hosted services. Resolution by layer:

| Layer | Solution |
|---|---|
| PostgreSQL | Cloudflare Hyperdrive (Phase 1) |
| synthesis-worker HTTP API | Expose behind Nginx HTTPS reverse proxy; call from CF Workers |
| Meilisearch | Same as synthesis-worker |
| Temporal gRPC | Not callable from CF Workers — server functions must run in Node.js context |

If CF Workers constraints become unmanageable in Phase 4–5: migrate TanStack Start server functions to a standalone Bun/Node.js server. CF Workers serves static assets and proxies API calls to Node.js. This is the escape hatch.
