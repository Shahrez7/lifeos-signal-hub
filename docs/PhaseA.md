# LifeOS Archive — Master Plan
## Phase A: Internal Consolidation → Phase B: Productization
 
---
 
# Architecture Audit: Every Service, Clear Verdict
 
No "keep just in case." Every service either earns its place or gets cut.
 
| Service | Verdict | Reason |
|---|---|---|
| **PostgreSQL (pgvector)** | ✅ Keep | Primary store for everything. Non-negotiable. |
| **Redis** | ✅ Keep | LangGraph checkpoints + Better Auth sessions. |
| **Qdrant** | ✅ Keep | Signal-to-signal semantic similarity. Powers duplicate detection and "related signals" feature. Can't replicate this cheaply with pgvector alone given the query patterns. |
| **Meilisearch** | ✅ Keep | Full-text search with faceting and highlighting. PostgreSQL full-text is not a drop-in replacement for the UX this enables. |
| **LiteLLM** | ✅ Keep | API gateway that lets you swap models (OpenAI, Gemini, Claude) without changing application code. Critical for cost control and model flexibility. |
| **synthesis-worker** | ✅ Keep | The intelligence engine. All embedding, clustering, analysis, generation, debate. |
| **n8n** | ✅ Keep | Cron scheduler only — ingest, embed, cluster, analyze, select. Simple and reliable for this use case. |
| **Temporal + temporal-worker** | ✅ Keep | Durable execution for the complex multi-step workflows (weekly intelligence pipeline, autonomous mode). Already built. |
| **MJML Server** | ✅ Keep | Renders MJML → HTML for email. Valid, lightweight. Add a raw-HTML fallback if it's down. |
| **Ghost** | ❌ Remove | You are not running a public CMS. Your content archive is already in `content_items` (body_md + body_html) in PostgreSQL. Ghost adds a MySQL sidecar, a separate auth system, and a content model you'd have to keep in sync. No scenario where Ghost earns its RAM cost here. Remove entirely. |
| **Ghost MySQL** | ❌ Remove | Goes with Ghost. |
| **Listmonk** | ❌ Remove | Listmonk is a bulk email sender for managed subscriber lists. You have zero external subscribers right now. In Phase B, subscriber email goes through Resend (a managed service API) — no self-hosted container needed. If you eventually reach 10k+ subscribers and need cost control, revisit then. Remove it now. |
| **MailHog** | ❌ Remove from prod | Dev-only email catcher. Move to `docker-compose.dev.yml` override only. Never in production. |
| **Ollama / Open WebUI / vLLM** | ❌ Do not add | API-based LLMs only. No self-hosted inference. LiteLLM already routes to OpenAI, Gemini, and Anthropic APIs. "Cheap tasks" route to GPT-4o-mini or Gemini Flash — already cheap enough. Adding Ollama means managing GPU resources, model weights, cold starts, and infrastructure you don't control. Not worth it. |
 
**Docker Compose after cleanup:** PostgreSQL, Redis, Qdrant, Meilisearch, LiteLLM, MJML Server, synthesis-worker, n8n, Temporal, temporal-worker. That's 10 services, down from 16.
 
---
 
# Phase A — Internal Consolidation
 
## A1. The Canonical Signal Pipeline (Most Critical Fix)
 
**The problem:** The newsletter, LinkedIn posts, and research articles each independently select their own signals. The signal picker UI doesn't constrain what the newsletter actually uses. Each artifact can produce completely different takes on the same week because they're drawing from different signal pools. This breaks editorial coherence.
 
**The fix:** One canonical weekly signal set. Every downstream artifact reads from it.
 
### Architecture
 
```
Ingest → Score → Embed
           ↓
   POST /select  (runs Sunday 08:00 via n8n)
   Stage 1: Global ranking by composite score
   Stage 2: Diversity constraints + semantic deduplication
           ↓
   weekly_signal_selections table
           ↓
   ┌─────────────────────────────────────┐
   │  Newsletter   │  Posts  │  Research │
   │  (section-mapped from canonical set)│
   └─────────────────────────────────────┘
```
 
### New table
 
```sql
CREATE TABLE weekly_signal_selections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  week_iso text NOT NULL,
  signal_id uuid REFERENCES signals(id) ON DELETE CASCADE,
  global_rank integer NOT NULL,
  category_rank integer NOT NULL,
  selected_for text[] NOT NULL DEFAULT '{}',  -- {'newsletter','posts','research'}
  diversity_group text,
  created_at timestamptz DEFAULT now(),
  UNIQUE(week_iso, signal_id)
);
```
 
### Selection algorithm (`POST /select` in synthesis-worker)
 
**Stage 1 — Global ranking:**
Pull all signals from the current week. Rank by composite score from `signal_scores`. Take top 50 as candidate pool.
 
**Stage 2 — Diversity constraints (configurable via `system_config`):**
 
```python
CATEGORY_QUOTAS = {
    "Infrastructure": 3,
    "Agents":         3,
    "LLMs":           2,
    "OSS":            2,
    "Enterprise":     2,
    "Uncategorized":  1,
}
TOTAL_SIGNALS = 15
MAX_SEMANTIC_OVERLAP = 0.82  # cosine similarity threshold
```
 
After applying category quotas, run pairwise Qdrant similarity on the selected set. For any two signals with cosine similarity > 0.82, drop the lower-ranked one. This prevents "3 slightly different papers about the same benchmark" from all making the cut.
 
**Stage 3 — Tag by artifact:**
- Top 15 overall → newsletter
- Top 7 by score → posts (one post per signal)
- Top 5 by score → research
### Wire generation to canonical selection
 
```python
async def get_signals_for_generation(
    signal_ids: list[str] | None,
    week_iso: str,
    content_type: str
) -> list[dict]:
    if signal_ids:
        # Explicit operator override — respect it
        return await fetch_signals_by_ids(signal_ids)
 
    selection = await fetch_canonical_selection(week_iso, content_type)
    if selection:
        return selection
 
    # No selection yet — run it now, then return
    await run_selection(week_iso)
    return await fetch_canonical_selection(week_iso, content_type)
```
 
### Newsletter section mapping
 
Each section draws only from signals thematically relevant to it. Prevents an infrastructure paper from ending up in the "Enterprise Moves" section.
 
```python
SECTION_SIGNAL_AFFINITY = {
    "frontier_signals":      ["LLMs", "OSS"],
    "infrastructure_shifts": ["Infrastructure"],
    "oss_radar":             ["OSS"],
    "agent_ecosystem":       ["Agents"],
    "enterprise_moves":      ["Enterprise"],
    "founder_ops":           ["Agents", "OSS", "Infrastructure"],
    "thesis_update":         None,  # uses the full canonical set for macro synthesis
}
```
 
---
 
## A2. Persona-Based Content Framing
 
**Phase A (internal):** Single persona, set via `system_config`. This makes every generation call contextually aware of who it's writing for.
 
```sql
INSERT INTO system_config (key, value) VALUES ('operator_persona', 'founder');
-- Valid: founder | investor | agency | enterprise | developer | researcher
```
 
Inject into every generation system prompt in `generate.py`:
 
```python
PERSONA_FRAMES = {
    "founder":    "Frame all implications as: what to build now, what position to take, what market is opening.",
    "investor":   "Frame all implications as: market timing, who benefits financially, what this signals about valuations.",
    "agency":     "Frame all implications as: new service lines to offer clients, pricing leverage, what to pitch.",
    "enterprise": "Frame all implications as: operational risk, vendor displacement, integration urgency.",
    "developer":  "Frame all implications as: what tools to evaluate, what to build with, what's worth learning.",
    "researcher": "Frame all implications as: research directions, methodology gaps, cross-domain implications.",
}
```
 
**Phase B (product):** Per-user persona from `user_profiles.persona`, set during onboarding. Same framing engine, different input per user.
 
---
 
## A3. Internal Dashboard Refinements
 
### Home (`/`) — Add
 
- **Pipeline status bar**: health check on synthesis-worker, Qdrant, Meilisearch, Temporal every 30 seconds. Green/red dot per service. Clicking red shows last error from `agent_runs`.
- **Weekly selection status**: is `weekly_signal_selections` populated for this week? How many signals? Direct link to approve/adjust.
- **Pending approvals count**: `content_items` with `status = 'ready'`. Prominent CTA — most time-sensitive action.
- **Signal velocity chart**: Recharts line chart of signal count per week, last 12 weeks, from `cluster_history`.
- **Weekly cost**: sum of `agent_runs.cost_usd` for the current week.
### Signals (`/signals`) — Fix
 
- **Weekly set badge**: signals in `weekly_signal_selections` for the current week get a visible badge.
- **Add/Remove from set**: button on each signal row — writes directly to `weekly_signal_selections`. This is how you curate the canonical set the intelligence engine uses for clustering, trend analysis, and default generation.
- **Duplicate indicator**: collapsed indicator on signals where `duplicate_of IS NOT NULL`.
### Content (`/content`) — Refactor
 
Remove: Ghost/Listmonk publish target panel.
 
**Signal picker — redesigned, not removed:**
 
The picker stays on the content page but works differently. It has two layers:
 
- **Top section — "This week's signals"**: shows the canonical set from `weekly_signal_selections` for the current week, pre-highlighted. These are the recommended signals. Generating with nothing selected uses these automatically.
- **Bottom section — "All signals"**: full searchable archive. Score, category, and date visible on each row. User can pick any signal regardless of whether it's in the canonical set.
Behaviour:
- **No signals selected** → generate using the canonical set for that content type (newsletter uses all 15, posts use top 7, research uses top 5). A "Using this week's top signals" label makes this transparent — not a black box.
- **Signals manually selected** → use exactly those signals, ignore canonical set entirely. Full override.
This means the picker serves two purposes: it surfaces the system's recommendation as the default, and it allows complete user control when needed. A user can quickly make a post about something that broke this morning without touching the canonical set at all.
 
Add:
- **Export Markdown**: downloads `body_md`
- **Email Preview**: opens `body_html` in a new tab
- **Send Email**: Resend API call to a configured internal address
- **Persona selector**: dropdown writing to `system_config.operator_persona` — lets you see how framing changes by regenerating with a different persona
- **Canonical signals audit**: on each generated content item, show which signals were used and whether they came from the canonical set or a manual override
Wire: debate score and subscores display (from Phase 4, currently not wired in UI).
 
### Agents (`/agents`) — Enhance
 
- **Debate transcript viewer**: click any `agent_run` to expand the full step-by-step debate chain (proposal → critique → adversarial → verification → synthesis → score). Data already exists in `agent_runs`.
- **Cost breakdown**: group by model and workflow. Shows what's expensive.
- **Autonomous mode toggle**: reads/writes `system_config.autonomous_mode`. Shows Temporal queue status.
### Archive (`/archive`) — Wire export
 
Server function that streams a CSV from `signals` JOIN `signal_scores` JOIN `analyses`. Wire to the existing export button.
 
---
 
## A4. LiteLLM Configuration — API Only
 
No Ollama. Everything routes to managed APIs.
 
```yaml
# /infrastructure/litellm/config.yaml
 
router_settings:
  routing_strategy: cost-based-routing
 
model_list:
  # Fast/cheap — entity extraction, duplicate reasoning, categorization
  - model_name: fast-model
    litellm_params:
      model: openai/gpt-4o-mini
      api_key: os.environ/OPENAI_API_KEY
 
  # Content generation — newsletters, posts, articles
  - model_name: generation-model
    litellm_params:
      model: gemini/gemini-2.5-flash
      api_key: os.environ/GEMINI_API_KEY
 
  # Quality/debate — scoring, adversarial review, synthesis
  - model_name: quality-model
    litellm_params:
      model: openai/gpt-4o
      api_key: os.environ/OPENAI_API_KEY
 
  # Embeddings
  - model_name: text-embedding-004
    litellm_params:
      model: gemini/text-embedding-004
      api_key: os.environ/GEMINI_API_KEY
```
 
Task routing:
- `fast-model`: entity extraction, duplicate detection reasoning, claim extraction, category classification
- `generation-model`: newsletter sections, LinkedIn posts, research articles
- `quality-model`: all debate agents (critic, adversarial, scoring, synthesis), verification
- `text-embedding-004`: all embedding calls
---
 
## A5. Email: Resend, No Containers
 
Ghost, Listmonk, MailHog out. Email in Phase A is one function:
 
```python
async def send_via_resend(to: str, subject: str, html: str):
    async with httpx.AsyncClient() as client:
        await client.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {RESEND_API_KEY}"},
            json={"from": RESEND_FROM, "to": [to], "subject": subject, "html": html}
        )
```
 
Used for: newsletter preview send to operator, daily cost alerts. That's it for Phase A.
 
In Phase B, use Resend Broadcast or Loops for subscriber delivery — managed service, no containers.
 
---
 
## A6. n8n Workflow Additions
 
Three new workflows:
 
1. **Weekly signal selection** — Sunday 08:00: calls `POST /select`. Canonical set ready before Monday.
2. **Post-ingest duplicate detection** — after every ingest sweep: Qdrant nearest-neighbor check, updates `signals.duplicate_of`. Already exists but not consistently triggered — make it reliable.
3. **Daily cost alert** — midnight: sum `agent_runs.cost_usd` for the day. If over `system_config.cost_alert_usd`, send via Resend.
---
 
## A7. Phase A Deliverables
 
### New files
```
/services/synthesis-worker/routes/select.py     -- canonical selection endpoint
src/db/migrations/0005_canonical_selection.sql  -- weekly_signal_selections table
src/lib/selection.functions.ts                  -- server functions for selection UI
```
 
### Modified files
```
/services/synthesis-worker/routes/generate.py  -- use canonical selection, persona framing
/infrastructure/docker-compose.yml             -- remove Ghost, ghost-db, listmonk, mailhog
/infrastructure/litellm/config.yaml            -- API-only model routing, no Ollama
/infrastructure/n8n/workflows/                 -- add 3 new workflows
src/routes/content.tsx                         -- remove Ghost/Listmonk, add persona + canonical audit
src/routes/signals.tsx                         -- weekly set badges + add/remove buttons
src/routes/index.tsx                           -- pipeline status, cost, velocity chart
src/routes/agents.tsx                          -- debate transcript viewer, cost breakdown
src/routes/archive.tsx                         -- wire CSV export
```
 
### Environment variables: remove
```
GHOST_URL
GHOST_ADMIN_API_KEY
GHOST_CONTENT_API_KEY
GHOST_DB_PASSWORD
LISTMONK_URL
LISTMONK_USERNAME
LISTMONK_PASSWORD
```
 
### Environment variables: add
```
RESEND_API_KEY=
RESEND_FROM=signals@yourdomain.com
OPERATOR_PERSONA=founder
WEEKLY_SIGNALS_COUNT=15
COST_ALERT_USD_DAILY=10.00
```
 
---