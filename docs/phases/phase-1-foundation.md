# Phase 1 — Foundation

## Goal

Replace Supabase-managed auth and database with a fully self-hosted infrastructure stack. Introduce Docker Compose for backend services. Preserve the existing TanStack Start frontend while swapping the entire backend layer: database client, authentication, and AI gateway.

## Current State (what already exists)

- TanStack Start frontend with dashboard, signals, trends, content, archive pages
- Supabase Auth (email/password, JWT, RLS policies) — **to be replaced**
- Full PostgreSQL schema in `supabase/migrations/` (signals, sources, signal_scores, clusters, analyses, content_items, agent_runs, ingest_runs, user_roles)
- Signal ingestion adapters: arXiv, GitHub, RSS, HackerNews (`src/lib/server/adapters.server.ts`)
- AI scoring via Lovable AI Gateway → Gemini 2.5 Flash (`src/lib/server/ai.server.ts`) — **to be replaced**
- No Docker Compose, no self-hosted services

## Architecture Decisions

### Auth: Better Auth

Replace Supabase Auth with **Better Auth** (`better-auth` npm package).

Reasons:
- TypeScript-native, installed as a package — no separate auth sidecar container required
- Has a PostgreSQL adapter that writes `users`, `sessions`, `accounts` tables alongside the existing schema
- Works as a TanStack Start server function middleware, mirroring the existing `requireSupabaseAuth` pattern
- Supports roles/permissions via a plugin
- Supports JWT mode — preserves the existing `installAuthFetch` Bearer token injection in `AuthGate.tsx`

Do not use Lucia (too manual) or Keycloak/Authentik (too heavy for Phase 1).

### Database Client: Drizzle ORM + postgres.js

Replace `@supabase/supabase-js` with **Drizzle ORM** (`drizzle-orm`) using `postgres` (postgres.js) as the driver.

Reasons:
- Generates TypeScript types from schema, replacing `src/integrations/supabase/types.ts`
- `drizzle-kit` provides a migration system replacing Supabase migrations for future changes
- Drizzle queries cleanly replace the `supabaseAdmin.from("table").select()` PostgREST API

### RLS: Remove, Enforce in TypeScript

Remove all PostgreSQL RLS policies and `auth.uid()` references. Enforce authorization in TypeScript server functions instead.

Reasoning: all DB access goes through server functions (no direct client→DB path), so RLS is redundant. The server is the sole DB client.

### AI Gateway: LiteLLM Proxy

Replace the Lovable AI Gateway (`https://ai.gateway.lovable.dev`) with a **LiteLLM** proxy running in Docker.

LiteLLM provides the same OpenAI-compatible `/v1/chat/completions` endpoint and routes to any backend (Gemini, Ollama, OpenAI). Zero changes to the `chatJson` calling pattern — only the base URL changes.

### Cloudflare Workers + TCP PostgreSQL

CF Workers cannot open TCP connections to a self-hosted PostgreSQL container. Resolution:
- **Local dev**: `postgres.js` over TCP (works fine)
- **Production CF Workers**: use **Cloudflare Hyperdrive** to proxy TCP PostgreSQL connections through WebSockets — zero application code change

## Docker Services (Phase 1)

| Service | Image | Port | Purpose |
|---|---|---|---|
| `postgres` | `pgvector/pgvector:pg16` | 5432 | Primary database |
| `redis` | `redis:7-alpine` | 6379 | Better Auth sessions, n8n queue |
| `qdrant` | `qdrant/qdrant:latest` | 6333/6334 | Vector store (wired, used in Phase 2) |
| `n8n` | `n8nio/n8n:latest` | 5678 | Workflow automation + ingestion scheduler |
| `litellm` | `ghcr.io/berriai/litellm:main-latest` | 4000 | LLM proxy → Gemini 2.5 Flash |

## Task List

### Infrastructure

1. **Export Supabase data** via `pg_dump` or Supabase dashboard before any cutover.

2. **Create `/infrastructure/docker-compose.yml`** with services: `postgres`, `redis`, `qdrant`, `n8n`, `litellm`. Define named volumes for data persistence.

3. **Create `/infrastructure/postgres/init.sql`** — consolidated schema SQL rewritten without Supabase-isms:
   - Remove all `references auth.users(id)` → replace with `references users(id)` (Better Auth table)
   - Remove all RLS policies and `auth.uid()` references
   - Remove Supabase-specific triggers (`on_auth_user_created` on `auth.users`)
   - Keep all domain tables, enums, indexes, `pgvector` extension
   - Keep: `sources`, `signals`, `signal_scores`, `clusters`, `cluster_signals`, `analyses`, `content_items`, `content_sources`, `agent_runs`, `ingest_runs`

4. **Create `/infrastructure/litellm/config.yaml`** — configure LiteLLM to proxy `google/gemini-2.5-flash` using `GEMINI_API_KEY`.

5. **Create `/infrastructure/n8n/workflows/ingestion-schedule.json`** — n8n workflow that calls the `/api/public/signals/upsert` webhook on a 6-hour cron schedule. Replaces manual `RUN_SWEEP` button clicks.

### Database Layer

6. **Install Drizzle.** Add `drizzle-orm`, `drizzle-kit`, `postgres` to `package.json`.

7. **Create `src/db/schema.ts`** — Drizzle table definitions mirroring the existing SQL schema. All enums, indexes, and relations typed. Replaces `src/integrations/supabase/types.ts`.

8. **Create `src/db/client.ts`** — exports a `db` Drizzle instance connected to `process.env.DATABASE_URL`.

9. **Create `drizzle.config.ts`** — points `drizzle-kit` at `src/db/schema.ts` and `DATABASE_URL`.

10. **Add `db:migrate`, `db:generate`, `db:studio` scripts** to `package.json`.

### Authentication

11. **Install Better Auth.** Add `better-auth` to `package.json`.

12. **Create `src/lib/auth/auth.ts`** — Better Auth config:
    - Email + password provider
    - Roles/permissions plugin
    - PostgreSQL adapter pointing to `DATABASE_URL`
    - JWT session token mode (not cookie sessions — preserves Bearer token injection)

13. **Create `src/lib/auth/middleware.ts`** — replaces `src/integrations/supabase/auth-middleware.ts`. Validates Better Auth JWT from `Authorization: Bearer <token>` header using `auth.api.getSession({ headers })`. Returns `{ userId, session }`.

14. **Create `src/lib/auth/roles.ts`** — exports `getUserRoles(userId)` and `isOperatorOrAdmin(userId)` via Drizzle queries. Replaces PG functions `has_role` and `is_operator_or_admin`.

15. **Add role bootstrap logic** in the Better Auth `onUserCreate` hook: if no users exist yet, assign `admin` + `operator`; otherwise assign `viewer`. Replicates the existing Supabase trigger behavior.

### Frontend Auth Migration

16. **Rewrite `src/components/auth/AuthGate.tsx`** — replace Supabase auth state listener with Better Auth client (`createAuthClient` from `better-auth/react`). Change `supabase.auth.signInWithPassword()` → `authClient.signIn.email()`. The `installAuthFetch` Bearer token injection pattern is preserved unchanged.

17. **Rewrite `src/components/layout/AppShell.tsx`** — replace `supabase.auth.signOut()` with `authClient.signOut()`.

### Server Functions Migration

18. **Rewrite `src/lib/dashboard.functions.ts`** — replace `supabaseAdmin.from("signals").select(...)` with Drizzle queries (`db.select().from(signals).leftJoin(...)`).

19. **Rewrite `src/lib/ingest.functions.ts`** — replace `supabaseAdmin` calls with Drizzle. Replace `requireSupabaseAuth` import with `requireAuth` from the new middleware.

20. **Rewrite `src/lib/score.functions.ts`** — replace `supabaseAdmin` with Drizzle. Update AI gateway base URL to `process.env.AI_GATEWAY_URL` (LiteLLM proxy).

21. **Rewrite `src/lib/server/ai.server.ts`** — replace hardcoded Lovable gateway URL with `process.env.AI_GATEWAY_URL ?? "http://localhost:4000"`. Switch from `LOVABLE_API_KEY` to `LITELLM_API_KEY`.

22. **Update `src/routes/api/public/signals.upsert.ts`** — replace `supabaseAdmin` import with `db` from Drizzle client.

### Cleanup

23. **Delete `src/integrations/supabase/` directory** once all imports are migrated.

24. **Remove `@supabase/supabase-js`** from `package.json`.

25. **Update `.env`** — remove all `SUPABASE_*` variables, add new vars (see below).

26. **Update `wrangler.jsonc`** — add new env vars; for production CF Workers, configure Hyperdrive binding for PostgreSQL.

## Files to Create

```
/infrastructure/docker-compose.yml
/infrastructure/postgres/init.sql
/infrastructure/litellm/config.yaml
/infrastructure/n8n/workflows/ingestion-schedule.json
src/lib/auth/auth.ts
src/lib/auth/middleware.ts
src/lib/auth/roles.ts
src/db/schema.ts
src/db/client.ts
drizzle.config.ts
```

## Files to Modify

```
src/components/auth/AuthGate.tsx
src/components/layout/AppShell.tsx
src/lib/dashboard.functions.ts
src/lib/ingest.functions.ts
src/lib/score.functions.ts
src/lib/server/ai.server.ts
src/routes/api/public/signals.upsert.ts
package.json
.env
wrangler.jsonc
```

## Files to Delete

```
src/integrations/supabase/auth-middleware.ts
src/integrations/supabase/client.server.ts
src/integrations/supabase/client.ts
src/integrations/supabase/types.ts
supabase/config.toml   (archive the migrations/ folder for reference)
```

## Environment Variables

Remove:
```
SUPABASE_PUBLISHABLE_KEY
SUPABASE_URL
VITE_SUPABASE_*
LOVABLE_API_KEY
```

Add:
```
# Database
DATABASE_URL=postgresql://lifeos:lifeos@localhost:5432/lifeos

# Auth
BETTER_AUTH_SECRET=<random-32-char-string>
BETTER_AUTH_URL=http://localhost:3000

# AI
AI_GATEWAY_URL=http://localhost:4000
LITELLM_API_KEY=sk-lifeos-internal
GEMINI_API_KEY=<your-gemini-api-key>

# Webhooks
LIFEOS_WEBHOOK_SECRET=<random-32-char-string>

# Services
QDRANT_URL=http://localhost:6333
REDIS_URL=redis://localhost:6379

# n8n
N8N_BASIC_AUTH_USER=admin
N8N_BASIC_AUTH_PASSWORD=<secret>
N8N_ENCRYPTION_KEY=<random-32-char-string>
```

## Verification Checklist

- [ ] `docker compose up -d` starts all 5 services without errors
- [ ] `psql $DATABASE_URL -c '\dt'` shows all 12 domain tables; `pgvector` extension active
- [ ] `curl http://localhost:4000/health` returns 200 from LiteLLM
- [ ] `curl http://localhost:6333/` returns Qdrant health JSON
- [ ] `bun run dev` — app boots with no Supabase errors in console
- [ ] Login screen works; first user registration → auto-promoted to admin
- [ ] Dashboard `RUN_SWEEP` executes, inserts signals via Drizzle
- [ ] Signal scoring calls LiteLLM proxy successfully
- [ ] n8n UI at `:5678` shows ingestion workflow scheduled

## Known Risks

1. **`auth.users` FK constraint.** `user_roles.user_id` currently references `auth.users(id)` — a Supabase-internal schema. In self-hosted PostgreSQL, `auth.users` does not exist. The init SQL must change this FK to reference Better Auth's `users` table. If missed, `CREATE TABLE` fails at startup.

2. **CF Workers + TCP PostgreSQL in production.** CF Workers cannot open TCP sockets to an external PostgreSQL server. For local dev, `postgres.js` over TCP works fine. For production CF Workers deployment, configure Cloudflare Hyperdrive.

3. **Better Auth JWT vs session cookies.** The existing `installAuthFetch` in `AuthGate.tsx` injects `Authorization: Bearer <token>` into local API calls. Configure Better Auth with JWT session tokens (not cookie-only mode) to preserve this pattern.

4. **LiteLLM tool calling with Gemini.** The `chatJson` function uses `tool_choice` for structured JSON extraction. LiteLLM translates OpenAI tool calling to Gemini's function calling API. Test this explicitly — the translation works but must be verified for the specific schema shape used.

5. **n8n workflow JSON compatibility.** n8n workflow JSON schemas change between versions. Ensure the exported `ingestion-schedule.json` targets the same n8n version pinned in Docker Compose.
