# Phase 3 — Content Engine

## Goal

Wire the content generation pipeline end-to-end: automated weekly newsletter drafts, LinkedIn post series, long-form research articles, MJML email rendering, and CMS publishing to Ghost and Listmonk. Replace all mock data in `src/routes/content.tsx` with a real generation and review workflow.

## Prerequisites

- Phase 2 complete: clusters computed, 10-dimension analyses available, at least 4 weeks of signals
- LiteLLM configured with a high-quality model for generation (Gemini 2.5 Pro or Flash — large context window required)
- Ghost and Listmonk instances running in Docker (added in this phase)

## Architecture Decisions

### Orchestration: n8n (Phase 3), LangGraph (Phase 4)

Phase 3 uses n8n workflows for content generation orchestration. n8n is sufficient because content generation is a linear pipeline (select signals → synthesize → generate → render → publish). LangGraph debate loops are introduced in Phase 4.

### Publishing: Ghost + Listmonk (both)

- **Ghost**: web articles and searchable archive (`ghost:5-alpine` + MySQL)
- **Listmonk**: email newsletter sending (self-hosted, uses existing PostgreSQL)

Run both in parallel. Ghost for long-form web publishing. Listmonk for subscriber email campaigns.

### Email Rendering: MJML Server

Add `mjml-server` Docker container. Content generation pipeline:
```
markdown body → Jinja2 MJML template → mjml-server → HTML email → Listmonk
```

### Content Generation Pipeline (3-step)

1. **Signal selection**: pick top 15 signals from the current week by composite score, clustered by topic
2. **Section synthesis**: one LLM call per newsletter section (Frontier Signals, Infrastructure Shifts, Open Source Radar, Agent Ecosystem, Enterprise Implications, Founder Opportunities, XArchiv Thesis)
3. **Assembly**: combine sections into final newsletter body

LinkedIn posts are separate: one post per top signal per week (5–7 posts), each generated independently.

### Review Gate: Manual Approval

All generated content starts as `status: ready` in `content_items`. Operators review via the dashboard before pushing to Ghost/Listmonk (`status: published`). The content page REGEN / EDIT / PUSH buttons are wired to real server functions in this phase.

### Prompt Management: Versioned TypeScript Files

Store prompts in `/packages/prompts/` as TypeScript files exporting typed template functions. Each file exports `buildPrompt(vars: Record<string, unknown>): ChatMessage[]`. This enables git-based prompt versioning.

## Docker Services (Added in Phase 3)

| Service | Image | Port | Purpose |
|---|---|---|---|
| `ghost` | `ghost:5-alpine` | 2368 | Web publishing CMS |
| `ghost-db` | `mysql:8` | 3306 | Ghost database |
| `listmonk` | `listmonk/listmonk:latest` | 9000 | Email newsletter sending |
| `mjml-server` | `adrianrudnik/mjml-server` | 15500 | MJML → HTML rendering |

Note: Ghost + MySQL add ~700MB RAM. Ensure ≥8GB available for the full Docker Compose stack.

## Task List

### Docker Infrastructure

1. **Add Ghost, Listmonk, mjml-server to `/infrastructure/docker-compose.yml`.**

2. **Configure Listmonk** to connect to the existing `lifeos` PostgreSQL instance with a separate schema (`listmonk`).

3. **Pre-seed Listmonk** with at least one subscriber list via Listmonk API or admin UI before testing campaign creation.

### Prompt Templates

4. **Create `/packages/prompts/` directory.**

5. **Create `/packages/prompts/newsletter-section.prompt.ts`** — generates one newsletter section given an array of signal summaries. Exports `buildNewsletterSectionPrompt({ section, signals })`.

6. **Create `/packages/prompts/linkedin-post.prompt.ts`** — generates a single LinkedIn post in the house style (concise, high-signal, contrast-driven, systems-oriented). Exports `buildLinkedInPostPrompt({ signal })`.

7. **Create `/packages/prompts/linkedin-article.prompt.ts`** — long-form article (2000–4000 words). Exports `buildLinkedInArticlePrompt({ topic, signals })`.

8. **Create `/packages/prompts/research-article.prompt.ts`** — deep research article with ecosystem mapping, trend synthesis, strategic positioning. Exports `buildResearchArticlePrompt({ topic, signals, analyses })`.

### Content Generation Service

9. **Create `/packages/templates/newsletter.mjml`** — MJML base template with sections for all 7 newsletter sections. Each section uses MJML variable slots filled by Jinja2 templating.

10. **Create `/services/synthesis-worker/routes/generate.py`** — `POST /generate` endpoint:
    - Accepts `{ content_type, signal_ids, week_iso, title? }`
    - Selects and ranks signals from PostgreSQL
    - Calls LiteLLM with appropriate prompt (from prompt templates, ported to Python string constants)
    - For newsletters: assembles 7 sections in parallel, then combines
    - Renders via MJML server for newsletter/email types
    - Stores result in `content_items` (body_md, body_html, status: ready)
    - Logs to `agent_runs` table with model, token usage, cost_usd

11. **Add Ghost publisher function** in `generate.py` — creates Ghost draft post via Admin API (`POST /ghost/api/admin/posts/`). Ghost Admin API uses JWT auth signed from the admin API key — implement the JWT signing per Ghost docs (Header.Payload.Signature from the key ID and secret).

12. **Add Listmonk publisher function** in `generate.py` — creates a Listmonk campaign via API (`POST /api/campaigns`), sets subject, HTML content (from MJML render), subscriber list. Changes to `scheduled` or triggers `send` on operator approval.

### TanStack Start Server Functions

13. **Create `src/lib/content.functions.ts`** with server functions:
    - `getContentItems({ status?, week_iso? })` — Drizzle query on `content_items`
    - `generateWeeklyNewsletter({ week_iso })` — triggers synthesis-worker `/generate`
    - `generateLinkedInPosts({ signal_ids })` — triggers for LinkedIn posts
    - `generateResearchArticle({ signal_ids, title })` — triggers for articles
    - `publishContentItem({ id })` — pushes approved content to Ghost/Listmonk
    - `regenerateContentItem({ id })` — saves current body to `content_versions`, re-runs generation
    - `exportContentMarkdown({ id })` — returns `body_md` as downloadable file

### Frontend Wiring

14. **Rewrite `src/routes/content.tsx`** — replace mock `contentItems` array with real `getContentItems` server function. Wire REGEN, EDIT, PUSH buttons to actual server functions. Wire the export button to `exportContentMarkdown`.

15. **Update `src/lib/dashboard.functions.ts`** — add `getContentItems` query for dashboard stats (content items by status this week).

### Database Schema

16. **Create Drizzle migration** — add `content_versions` table:
    ```
    content_id uuid references content_items(id)
    body_md text
    body_html text
    version_num integer
    created_at timestamptz
    ```

17. **Update `agent_runs` writes** — populate `cost_usd` and `model` from LiteLLM response headers (`x-litellm-usage`) to track per-generation costs.

### n8n Workflow

18. **Add n8n workflow: Weekly Content Generation** — triggers every Sunday at 09:00:
    - Call synthesis-worker `POST /generate` for newsletter (full 7-section)
    - Call `POST /generate` for 5 LinkedIn posts (one per top signal)
    - Call `POST /generate` for 1 article outline
    - Optional: send Slack/email notification to operator for review (n8n has Slack + email nodes)

### Export

19. **Add archive CSV/JSON export** — wire the existing `EXPORT.csv` button in `src/routes/archive.tsx` to a server function that queries Drizzle and streams a CSV response.

## Files to Create

```
/packages/prompts/newsletter-section.prompt.ts
/packages/prompts/linkedin-post.prompt.ts
/packages/prompts/linkedin-article.prompt.ts
/packages/prompts/research-article.prompt.ts
/packages/templates/newsletter.mjml
/services/synthesis-worker/routes/generate.py
src/lib/content.functions.ts
Drizzle migration: content_versions table
```

## Files to Modify

```
/infrastructure/docker-compose.yml    (add ghost, ghost-db, listmonk, mjml-server)
src/routes/content.tsx                (real data + wired buttons)
src/routes/archive.tsx                (wire export button)
src/lib/dashboard.functions.ts        (add getContentItems stats)
src/db/schema.ts                      (add content_versions table)
```

## Environment Variables (Added)

```
GHOST_URL=http://localhost:2368
GHOST_ADMIN_API_KEY=<key-id>:<key-secret>
GHOST_CONTENT_API_KEY=<key>
LISTMONK_URL=http://localhost:9000
LISTMONK_USERNAME=admin
LISTMONK_PASSWORD=<secret>
MJML_SERVER_URL=http://localhost:15500
GENERATION_MODEL=google/gemini-2.5-flash
```

## Verification Checklist

- [ ] Content page shows real `content_items` from DB (not mock data)
- [ ] "Generate Newsletter" button triggers LLM generation, creates `content_items` row with `status: ready`
- [ ] REGEN button replaces body_md, saves previous body to `content_versions`
- [ ] PUSH button creates a Ghost draft post (articles) or Listmonk campaign (newsletters)
- [ ] MJML renders to valid HTML (verify in an email client preview tool)
- [ ] n8n weekly workflow fires and creates 3+ content items automatically
- [ ] `agent_runs` rows are populated with model name and cost_usd after generation

## Known Risks

1. **Ghost Admin API authentication.** Ghost uses a custom JWT-based Admin API auth generated from the admin API key (`<id>:<secret>` format). It is NOT a standard Bearer token. Implement the JWT signing algorithm per the Ghost Admin API docs (HMAC-SHA256, 5-minute expiry).

2. **Listmonk subscriber list requirement.** Listmonk requires at least one subscriber list and at least one subscriber to create campaigns. Pre-seed via Listmonk admin UI (`http://localhost:9000`) before running the generation pipeline.

3. **LLM context window.** Generating a full newsletter from 15 signals may require 10–20k tokens of context. Gemini 2.5 Flash/Pro has a 1M token context window — sufficient. Do not use models with 8k context limits for this task.

4. **Ghost + MySQL RAM.** Ghost uses ~400MB, MySQL ~300MB. Total Docker Compose memory across all services grows to ~3GB. Ensure the development machine has at least 8GB RAM available for Docker.

5. **MJML server cold start.** The `mjml-server` container may have a slow cold start (Node.js runtime loading MJML). Add a retry with backoff to the MJML render call in `generate.py`.
