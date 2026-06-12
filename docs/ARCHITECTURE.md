# LifeOS Signal Hub — Architecture & Overview

---

## Part I —  Overview

### What is LifeOS Signal Hub?

LifeOS Signal Hub is an **autonomous AI intelligence platform** that monitors the frontier of artificial intelligence — research papers, open-source projects, technical blogs, industry announcements — and turns that raw information stream into structured knowledge, scored insights, published content, and startup opportunity briefs. Without a single human analyst.

Think of it as a full-time AI research analyst that never sleeps, never misses a paper, and produces a weekly intelligence report automatically.

---

### The Problem It Solves

The AI field produces hundreds of significant developments every week across arXiv, GitHub, Hacker News, technical blogs, and research labs. No individual or small team can read all of it, understand what matters, and synthesize it into actionable intelligence.

Today's options are:
- **Expensive analyst firms** (Gartner, CB Insights) — slow, generic, costly
- **Manual newsletters** (written by humans, limited scale, subjective)
- **Raw RSS feeds / news aggregators** — no scoring, no synthesis, no insight

LifeOS Signal Hub is **none of those**. It is infrastructure: a fully automated, self-improving system that ingests everything, scores it, clusters it into themes, detects trends before they peak, generates content, and surfaces startup opportunities — all without human intervention.

---

### What It Produces Each Week (Automatically)

| Output | Description |
|---|---|
| **Newsletter** | Full AI intelligence briefing — scored signals, trend analysis, curated highlights |
| **LinkedIn Article** | Long-form research piece on the dominant theme of the week |
| **LinkedIn Posts** | 3–5 short posts on individual high-signal developments |
| **X/Twitter Posts** | Punchy takes on notable signals |
| **Research Archive** | Every signal stored, embedded, and searchable forever |
| **Trend Predictions** | Statistical forecasts of which topics will surge next week |
| **Opportunity Briefs** | Structured startup opportunity analyses with market size estimates |
| **Ecosystem Graph** | A live knowledge graph of organizations, models, frameworks, and their relationships |

---

### Why This Is Valuable

**Proprietary data flywheel.** Every signal ingested makes the system smarter. After six months, the platform has a signal corpus that competitors cannot replicate. Trend models improve. Entity relationships deepen. The system builds proprietary knowledge that cannot be purchased.

**Zero marginal cost per week.** After setup, the cost of producing a full intelligence report is the OpenAI API call cost — roughly $2–5 per complete weekly run. A human analyst doing the same work costs $50,000–$150,000 per year.

**Infrastructure-first, not product-first.** The platform is modular and self-hostable. Every component — database, AI gateway, workflow engine, email system, content management — is open-source and replaceable. There is no vendor lock-in.

**Autonomous mode.** When autonomous mode is enabled, the system runs the full weekly pipeline — ingest, synthesize, debate, quality-check, publish — without any human involvement. A kill switch (`POST /system/autonomous/disable`) halts everything instantly.

---

### The Competitive Moat

1. **Signal corpus depth** — 188 signals already in the database after initial ingestion. Grows every week.
2. **Debate-hardened content** — before any content is published, it passes through a multi-agent debate loop (adversarial agent attacks it, verification agent fact-checks it, synthesis agent defends and improves it). Most AI content tools skip this step.
3. **Proprietary scoring** — signals are scored across multiple dimensions by a specialized scoring model. The system learns which sources and topics produce high-value signals.
4. **Entity knowledge graph** — 42 entities (organizations, models, frameworks, papers) already mapped with 29 relationships. Grows automatically from signal ingestion.

---

### Business Model Paths

- **SaaS platform** — subscription access to the weekly intelligence report and opportunity briefs
- **White-label** — operators run their own instance focused on a specific domain (biotech, fintech, robotics)
- **API** — sell access to the scored signal feed, trend predictions, and opportunity briefs
- **Content monetization** — newsletter subscription (Ghost), LinkedIn audience

---

## Part II — Technical Architecture

### System Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                         INGESTION LAYER                             │
│  n8n (scheduler) → /api/internal/ingest → Adapters                 │
│  Sources: arXiv, GitHub, RSS, HackerNews                            │
└──────────────────────────────┬──────────────────────────────────────┘
                               │  raw signals → PostgreSQL
┌──────────────────────────────▼──────────────────────────────────────┐
│                        SYNTHESIS LAYER                              │
│  synthesis-worker (FastAPI :8001)                                   │
│  ┌─────────┐  ┌──────────┐  ┌──────────┐  ┌─────────────────────┐  │
│  │  Embed  │  │  Score   │  │ Cluster  │  │     Analyze         │  │
│  │ Qdrant  │  │ LiteLLM  │  │ K-means  │  │ Trend + Ecosystem   │  │
│  └─────────┘  └──────────┘  └──────────┘  └─────────────────────┘  │
└──────────────────────────────┬──────────────────────────────────────┘
                               │  embeddings → Qdrant
                               │  scores, clusters → PostgreSQL
┌──────────────────────────────▼──────────────────────────────────────┐
│                       GENERATION LAYER                              │
│  synthesis-worker: /generate                                        │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │  CrewAI 4-agent research crew → content draft                 │  │
│  │  LangGraph debate loop → adversarial review → quality score   │  │
│  └───────────────────────────────────────────────────────────────┘  │
│  If score ≥ threshold: auto-promote to featured                     │
└──────────────────────────────┬──────────────────────────────────────┘
                               │  content_items → PostgreSQL
┌──────────────────────────────▼──────────────────────────────────────┐
│                       PUBLICATION LAYER                             │
│  Ghost CMS (newsletter + articles)                                  │
│  Listmonk (email delivery)                                          │
│  MJML server (HTML email rendering)                                 │
└─────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────┐
│                   INTELLIGENCE LAYER (Phase 5)                      │
│  Temporal worker: WeeklyIntelligenceWorkflow (full pipeline)        │
│  ├── /trend-predict     ARIMA/SES forecasting per cluster           │
│  ├── /opportunity-extract  4-agent CrewAI → opportunity briefs      │
│  ├── /ecosystem/update  LLM entity extraction → knowledge graph     │
│  └── /system/config     kill switch + autonomous mode               │
└─────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────┐
│                         FRONTEND (TanStack Start)                   │
│  Dashboard · Signals · Trends · Content · Archive                   │
│  Agents · Opportunities · Ecosystem                                 │
└─────────────────────────────────────────────────────────────────────┘
```

---

### Technology Stack

#### Infrastructure (Docker Compose)

| Service | Image / Tech | Port | Purpose |
|---|---|---|---|
| `postgres` | pgvector/pgvector:pg16 | 5432 | Primary database + vector extension |
| `redis` | redis:7-alpine | 6379 | LangGraph state, caching |
| `qdrant` | qdrant/qdrant | 6333 | Vector similarity search |
| `meilisearch` | getmeili/meilisearch | 7700 | Full-text search |
| `litellm` | berriai/litellm | 4000 | OpenAI API gateway + routing |
| `temporal` | temporalio/auto-setup:1.25.0 | 7233 | Durable workflow engine |
| `temporal-ui` | temporalio/ui:2.31.2 | 8233 | Temporal workflow dashboard |
| `ghost` | ghost:5-alpine | 2368 | Newsletter / article CMS |
| `ghost-db` | mysql:8 | — | Ghost database |
| `listmonk` | listmonk/listmonk | 9000 | Email list + campaign delivery |
| `mjml-server` | adrianrudnik/mjml-server | 15500 | MJML → HTML email rendering |
| `mailhog` | mailhog/mailhog | 1025/8025 | SMTP capture for development |
| `n8n` | n8nio/n8n | 5678 | Scheduled triggers + webhooks |

#### Application Services

| Service | Language | Location | Purpose |
|---|---|---|---|
| `synthesis-worker` | Python 3.11 + FastAPI | `services/synthesis-worker/` | All AI processing: embed, score, cluster, generate, debate, ecosystem, trend, opportunity |
| `temporal-worker` | Python 3.11 + temporalio | `services/temporal-worker/` | Registers and executes Temporal workflow definitions |
| Web app | TypeScript + TanStack Start | `src/` | SSR frontend + server functions (ingest, score, auth) |

#### Key Libraries

| Library | Use |
|---|---|
| `drizzle-orm` | TypeScript ORM, PostgreSQL |
| `better-auth` | Authentication (sessions, JWT) |
| `temporalio` | Temporal Python SDK |
| `langgraph` | LangGraph debate loop state machine |
| `crewai` | Multi-agent research and opportunity crews |
| `statsmodels` | ARIMA / SES time-series forecasting |
| `asyncpg` | Async PostgreSQL driver in Python |
| `httpx` | Async HTTP client in Python |
| `@tanstack/react-router` | File-based routing with type safety |
| `@tanstack/react-start` | SSR + server functions |

---

### Data Flow: Signal Lifecycle

A signal travels through 6 distinct stages from raw URL to published insight:

```
1. INGEST
   Source adapter (arXiv/GitHub/RSS/HN) → fetch metadata + abstract
   → Deduplication check (title hash)
   → INSERT INTO signals (status: 'raw')

2. EMBED
   signal.title + signal.summary_raw
   → LiteLLM /v1/embeddings (text-embedding-3-small, 1536-dim)
   → Qdrant upsert (collection: signals)
   → signals.embedding_id = qdrant_point_id

3. SCORE
   LiteLLM /v1/chat/completions (gpt-4o-mini)
   → Structured JSON score: relevance, novelty, technical_depth, actionability
   → INSERT INTO signal_scores
   → signals.status = 'scored', signals.score = weighted_average

4. CLUSTER
   Fetch all embeddings from Qdrant
   → K-means clustering (scikit-learn, k=auto)
   → Assign signals to clusters
   → INSERT INTO clusters, cluster_signals

5. ANALYZE
   Top-N signals per cluster (by score)
   → LiteLLM analysis chain: summarize → extract_themes → generate_narrative
   → INSERT INTO analyses

6. GENERATE + DEBATE
   CrewAI research crew → draft content
   LangGraph: [researcher → critic → adversarial → verification → synthesizer → scorer]
   → If score ≥ threshold: content_items.featured = true
   → Publish to Ghost + Listmonk
```

---

### Database Schema (26 tables)

#### Core Signal Tables

| Table | Purpose |
|---|---|
| `signals` | Raw ingested signals: title, url, source, summary_raw, score, embedding_id, cluster_id |
| `sources` | Configured ingestion sources: url, type (rss/arxiv/github/hn), enabled |
| `signal_scores` | Per-signal scoring breakdown: relevance, novelty, technical_depth, actionability |
| `ingest_runs` | Audit log of each ingestion run: signals_ingested, signals_skipped, duration |

#### Processing Tables

| Table | Purpose |
|---|---|
| `clusters` | Semantic clusters: label, top_keywords, signal_count |
| `cluster_signals` | Many-to-many: signal → cluster membership |
| `analyses` | LLM-generated cluster analysis: summary, key_themes, narrative |
| `cluster_history` | Weekly signal count snapshots per cluster (feeds ARIMA) |
| `cluster_predictions` | ARIMA/SES forecasts: projected_growth, confidence, narrative_text |

#### Content Tables

| Table | Purpose |
|---|---|
| `content_items` | Generated content: type (newsletter/article/post), body, score, featured, published |
| `content_versions` | Version history of content drafts |
| `prompt_versions` | Versioned prompt templates used for generation |
| `evaluation_metrics` | Per-content quality metrics from debate loop |

#### Intelligence Tables (Phase 5)

| Table | Purpose |
|---|---|
| `opportunities` | Startup opportunity briefs: title, technology, market_size_estimate, key_risks, comparable_companies, score |
| `contradictions` | Detected claim contradictions between signals: claim_text, probability |
| `narratives` | Tracked narrative shifts over time: theme, start_week, end_week, shift_description |
| `entity_nodes` | Knowledge graph nodes: name, kind (Organization/Model/Framework/Benchmark/Paper) |
| `entity_edges` | Knowledge graph edges: from_id, to_id, relation, source_signal_id |
| `system_config` | Key-value operational config: autonomous_mode, debate_enabled, ingest_enabled |

#### Auth + Agent Tables

| Table | Purpose |
|---|---|
| `user` | Better Auth users |
| `session` | Better Auth sessions |
| `account` | OAuth account links |
| `verification` | Email verification tokens |
| `user_roles` | Role assignments (admin/viewer) |
| `agent_runs` | Temporal + n8n workflow execution log |

---

### AI Gateway: LiteLLM

All LLM calls route through LiteLLM at `http://litellm:4000`. This provides:
- **Single API key** for the entire system
- **Model aliasing** — `generation-model`, `gpt-4o-mini`, `gpt-4o`, `text-embedding-004` all resolve to OpenAI endpoints
- **Cost tracking** via LiteLLM's request logging
- **Swap models without code changes** — change `config.yaml`, restart

Current model routing (`infrastructure/litellm/config.yaml`):

| Alias | Real model | Used for |
|---|---|---|
| `gpt-4o-mini` | openai/gpt-4o-mini | Scoring, entity extraction, embeddings (fast, cheap) |
| `gpt-4o` | openai/gpt-4o | Quality evaluation, debate verification |
| `text-embedding-004` | openai/text-embedding-3-small | Signal embeddings (1536-dim) |
| `generation-model` | openai/gpt-4o | Content generation, analysis narratives |

---

### Synthesis Worker API (18 endpoints)

The synthesis-worker (`services/synthesis-worker/main.py`) is the AI processing engine. All routes:

**Ingestion & Scoring**
- `POST /embed` — embed signals into Qdrant
- `POST /score` — LLM score a batch of signals
- `POST /cluster` — K-means cluster all embedded signals
- `POST /analyze` — LLM narrative analysis of top signals

**Content Generation**
- `POST /generate` — full content generation pipeline (CrewAI + debate)
- `POST /debate` — run debate loop on existing content_item
- `GET /content` — list content items

**Phase 5: Intelligence**
- `POST /ecosystem/update` — extract entities from signals → knowledge graph
- `GET /ecosystem/neighbors/{entity}` — recursive CTE depth-2 graph traversal
- `GET /ecosystem/stats` — node/edge counts by kind
- `POST /trend-predict` — write cluster snapshots, run ARIMA/SES, generate narratives
- `GET /trend-predict/flagged` — clusters with confidence ≥ 0.7
- `POST /opportunity-extract` — 4-agent CrewAI pipeline → opportunity brief
- `GET /opportunity-extract/list` — paginated opportunity list
- `GET /system/config` — read all system_config keys
- `POST /system/config` — write any system_config key
- `POST /system/autonomous/enable` — enable autonomous mode
- `POST /system/autonomous/disable` — disable + cancel pending Temporal workflows

---

### Debate Loop (LangGraph)

Content quality is enforced by a 6-node LangGraph state machine before any content is published:

```
researcher ──► critic ──► adversarial ──► verification ──► synthesizer ──► scoring
                │                                                    ▲
                └──────────────── (score ≥ threshold) ──────────────┘
                    (light mode: skip adversarial)
```

| Node | Role |
|---|---|
| `researcher` | CrewAI 3-agent crew: SignalReviewer + ContentResearcher + FactChecker |
| `critic` | Evaluates draft quality. Routes to `adversarial` (full) or `synthesizer` (light) |
| `adversarial` | Attacks the content: finds errors, weak arguments, missing context |
| `verification` | Fact-checks the adversarial critique, moderates extreme claims |
| `synthesizer` | Incorporates verified feedback, produces improved draft |
| `scoring` | Final quality score (0–100). If ≥ threshold: promote to featured |

State persists across rounds in Redis (`LANGGRAPH_REDIS_URL`). Max 3 rounds. Configurable via `DEBATE_MAX_ROUNDS`, `DEBATE_SCORE_THRESHOLD`.

---

### Temporal Workflows

Temporal (`temporal:7233`, namespace: `lifeos`, task queue: `lifeos-main`) provides durable execution for long-running pipelines.

#### WeeklyIntelligenceWorkflow

Full autonomous weekly pipeline. Triggered manually or on cron schedule:

```
run_ingest          (30min timeout, 3 retries)
    │
run_embed           (30min timeout)
    │
run_score           (20min timeout)
    │
run_cluster         (10min timeout)
    │
run_analyze         (60min timeout)
    │
generate_content × 5  (newsletter, linkedin_post, linkedin_article, x_post, research_article)
    │
run_debate × N      (per content item)
    │
review_gate ─── autonomous_mode=false ──► await approve_publish signal (48h timeout)
    │               autonomous_mode=true ──► auto-proceed if score ≥ threshold
    │
publish_to_ghost + publish_to_listmonk
```

If the workflow is killed mid-run (restart, crash), Temporal replays from the last completed activity. No data is lost.

**approve_publish signal:** When `autonomous_mode=false`, the workflow pauses at the review gate. Send `temporal workflow signal --name approve_publish` to release it. The 48-hour timeout acts as a dead-man's switch — if no approval arrives, the workflow times out gracefully.

#### TrendPredictionWorkflow
Lightweight workflow that triggers synthesis-worker `/trend-predict`. Designed for weekly cron scheduling.

#### OpportunityExtractionWorkflow
Lightweight workflow that triggers synthesis-worker `/opportunity-extract`. Designed for weekly cron scheduling.

---

### Trend Prediction (ARIMA / SES)

`services/synthesis-worker/routes/trend_predict.py`

Each week, `POST /trend-predict` writes a `cluster_history` row for each active cluster (signal count for the week). After enough history accumulates:

- **≥ 30 weeks of data per cluster**: ARIMA model (`statsmodels.tsa.statespace.SARIMAX`)
- **< 30 weeks of data**: SES fallback (`statsmodels.tsa.holtwinters.SimpleExpSmoothing`)

A cluster is flagged as "pre-trending" if its projected 2-week growth exceeds `TREND_PREDICTION_SIGMA` (default: 2.0) standard deviations above its historical mean. Flagged clusters receive an LLM-generated narrative: "This cluster is likely to produce a major development because..."

Predictions are stored in `cluster_predictions` and surfaced at `GET /trend-predict/flagged`.

---

### Entity Knowledge Graph

`services/synthesis-worker/routes/ecosystem.py`

Entity extraction runs via `POST /ecosystem/update`. For each signal, an LLM call extracts `(subject, predicate, object)` triples:

- **Node kinds**: Organization, Model, Framework, Benchmark, Paper
- **Edge relations**: influences, competes_with, builds_on, funded_by, acquired_by, released

Stored in `entity_nodes` and `entity_edges`. Traversed via recursive PostgreSQL CTE (depth configurable, max 3 hops).

Current graph state: 42 nodes, 29 edges, populated from 188 signals.

**Market entity memberships:** `POST /entities/assign` (`services/synthesis-worker/routes/entities.py`) links signals to companies/products (LLM + candidate retrieval), storing `signal_entity_memberships`, `entity_week_stats`, and `entity_rollups`. `entity_nodes.normalized_key` dedupes aliases; `docs/entity-trends-spec.md` is the runbook. Triple extraction (`POST /ecosystem/update`) writes the same nodes for graph edges.

---

### Opportunity Extraction (CrewAI)

`services/synthesis-worker/routes/opportunity.py`

4-agent sequential CrewAI pipeline:

```
SignalReviewAgent       Reads top-scored signals for the week
    │
GapAnalysisAgent        Identifies technology gaps and unmet needs
    │
OpportunityFormulatorAgent   Writes a structured opportunity brief
    │
ValidatorAgent          Scores the brief (0–100), provides feedback
```

Output written to `opportunities` table:
```json
{
  "title": "Next-Gen AI Infrastructure for Efficient Training and Inference",
  "technology": "AI Infrastructure Solutions",
  "market_size_estimate": "USD 100 billion by 2026, CAGR 25%",
  "key_risks": ["High competition...", "Rapid obsolescence..."],
  "comparable_companies": ["Lambda Labs", "Cerebras", "AWS"],
  "score": 85,
  "status": "draft"
}
```

---

### Frontend Routes

Built with TanStack Start (React SSR) + TanStack Router. File-based routing under `src/routes/`.

| Route | Page |
|---|---|
| `/` | Dashboard — system stats, recent signals, active clusters |
| `/signals` | Signal browser — filterable by source, score, cluster |
| `/trends` | Cluster trend view — signal velocity per cluster |
| `/content` | Content library — generated articles, newsletters, posts |
| `/archive` | Full signal archive with full-text search (Meilisearch) |
| `/agents` | Agent run monitor — live Temporal + n8n workflow status |
| `/opportunities` | Opportunity briefs — scored startup opportunities |
| `/ecosystem` | Entity knowledge graph — search entities, explore relationships |
| `/api/public/signals/upsert` | Webhook — external signal ingestion |
| `/api/public/health` | Health check |
| `/api/internal/ingest` | Trigger ingestion (internal key protected) |
| `/api/internal/score` | Trigger scoring (internal key protected) |
| `/api/internal/synthesize` | Trigger synthesis (internal key protected) |
| `/api/auth/$` | Better Auth handler (sign-in, sign-out, session) |

---

### Authentication

Better Auth (`better-auth`) with PostgreSQL adapter. Session tokens stored in `localStorage` (`lifeos-session-token`), sent as `Authorization: Bearer <token>` on every request. Server functions validate via `auth.api.getSession()`.

Role model: `admin` (full access) / `viewer` (read-only). Enforced in server functions via `user_roles` table.

---

### Autonomous Mode

When `system_config.autonomous_mode = true`:
- `WeeklyIntelligenceWorkflow` skips the operator approval gate
- Content that passes debate scoring is published directly to Ghost + Listmonk
- No human intervention required

Hard publish guardrails:
- Debate score must be ≥ `DEBATE_SCORE_THRESHOLD` (default: 85)
- Factual accuracy sub-score must be ≥ 95 (enforced in debate loop verification node)

Kill switch: `POST /system/autonomous/disable` on the synthesis-worker sets `autonomous_mode=false` in `system_config` and calls the Temporal client to cancel any pending workflows.

Default: `AUTONOMOUS_MODE=false`.

---

### Environment Variables Reference

```bash
# Database
DATABASE_URL=postgresql://lifeos:lifeos@localhost:5432/lifeos

# Auth
BETTER_AUTH_SECRET=<hex-32>
BETTER_AUTH_URL=http://localhost:3000

# AI Gateway (OpenAI via LiteLLM)
AI_GATEWAY_URL=http://localhost:4000
LITELLM_API_KEY=sk-lifeos-internal
OPENAI_API_KEY=<your-openai-key>

# Services
QDRANT_URL=http://localhost:6333
REDIS_URL=redis://localhost:6379
MEILISEARCH_URL=http://localhost:7700
MEILISEARCH_MASTER_KEY=<key>
SYNTHESIS_WORKER_URL=http://localhost:8001

# Ingestion & Security
LIFEOS_WEBHOOK_SECRET=<hex-32>
INTERNAL_API_KEY=<hex-32>

# Content Publication
GHOST_URL=http://localhost:2368
GHOST_ADMIN_API_KEY=<id>:<secret>
LISTMONK_URL=http://localhost:9000
LISTMONK_USERNAME=admin
LISTMONK_PASSWORD=<password>

# Workflow Engine (Phase 5)
TEMPORAL_HOST=localhost:7233
TEMPORAL_NAMESPACE=lifeos
TEMPORAL_TASK_QUEUE=lifeos-main

# Intelligence (Phase 5)
AUTONOMOUS_MODE=false
CONTRADICTION_THRESHOLD=0.85
TREND_PREDICTION_SIGMA=2.0

# Debate Loop (Phase 4)
DEBATE_ENABLED=false
DEBATE_SCORE_THRESHOLD=85
DEBATE_MAX_ROUNDS=3
DEBATE_MODEL=gpt-4o-mini
QUALITY_MODEL=gpt-4o
ADVERSARIAL_INTENSITY=0.7

# n8n Automation
N8N_BASIC_AUTH_USER=admin
N8N_BASIC_AUTH_PASSWORD=<password>
N8N_ENCRYPTION_KEY=<hex-16>
```

---

### Monorepo Structure

```
lifeos-signal-hub/
├── src/                          # TanStack Start frontend + server functions
│   ├── routes/                   # File-based routes (UI + API endpoints)
│   ├── components/               # React components
│   ├── lib/                      # Server functions: ingest, score, dashboard, search
│   │   ├── auth/                 # Better Auth setup
│   │   └── server/               # Adapters, AI client, scoring
│   └── db/                       # Drizzle schema + client
│
├── services/
│   ├── synthesis-worker/         # Python FastAPI — all AI processing
│   │   ├── agents/               # LangGraph debate graph nodes
│   │   └── routes/               # FastAPI routers: generate, score, ecosystem, etc.
│   └── temporal-worker/          # Python Temporal worker
│       ├── workflows/            # Workflow definitions
│       └── activities/           # Activity implementations (HTTP wrappers)
│
├── infrastructure/
│   ├── docker-compose.yml        # All 14 services
│   ├── postgres/init.sql         # Schema bootstrap (pgvector extension)
│   └── litellm/config.yaml       # Model routing (OpenAI only)
│
├── packages/
│   ├── prompts/                  # Versioned prompt templates
│   ├── templates/                # MJML email templates
│   └── schemas/                  # Shared Zod/Pydantic contracts
│
├── drizzle/                      # Database migration files
│   ├── 0000_*.sql                # Phase 1 schema
│   ├── 0001_*.sql → 0003_*.sql   # Phases 2–4 additions
│   └── 0004_phase5_intelligence.sql  # Phase 5: 8 new tables
│
└── docs/
    ├── ARCHITECTURE.md           # This file
    ├── plan.md                   # Original system design brief
    └── phases/                   # Phase-by-phase implementation specs
        ├── phase-1-foundation.md
        ├── phase-2-synthesis-engine.md
        ├── phase-3-content-engine.md
        ├── phase-4-engineer-loops.md
        └── phase-5-advanced-intelligence.md
```

---

### Phase Implementation Status

| Phase | Name | Status | Key Deliverable |
|---|---|---|---|
| 1 | Foundation | ✅ Complete | Self-hosted Postgres, Better Auth, Drizzle, signal ingestion |
| 2 | Synthesis Engine | ✅ Complete | Qdrant embeddings, K-means clustering, LLM scoring + analysis |
| 3 | Content Engine | ✅ Complete | Ghost CMS, Listmonk email, MJML templates, CrewAI generation |
| 4 | Agent Loops | ✅ Complete | LangGraph 6-node debate loop, adversarial quality control |
| 5 | Advanced Intelligence | ✅ Complete | Temporal workflows, trend forecasting, opportunity extraction, entity graph |

**Current system state (as of 2026-W19):**
- 188 signals ingested and scored
- 6 content items generated
- 59 agent runs recorded
- 42 entity nodes, 29 edges in knowledge graph
- 2 opportunity briefs extracted
- 11 cluster history snapshots (trend forecasting accumulating)
- All 14 Docker services running
