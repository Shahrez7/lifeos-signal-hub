# LifeOS Signals — Product app (`apps/web`)

Next.js customer-facing app (port **3001**). Uses the same PostgreSQL database as the internal engine.

## Sprint 0 — Quick start

### 1. Prerequisites

- **Node.js** 20+
- **Docker Desktop** (for local Postgres + engine stack), **or** a remote `DATABASE_URL` from your team
- **Better Auth** secret (same as internal engine — copy from repo root `.env`)

### 2. Environment

```bash
cp .env.local.example .env.local
```

Edit `apps/web/.env.local`:

- `DATABASE_URL` — same as repo root `.env` (default: `postgresql://lifeos:lifeos@localhost:5432/lifeos`)
- `BETTER_AUTH_SECRET` — copy from repo root `.env` (must match internal app if sharing users)
- `BETTER_AUTH_URL` — `http://localhost:3001` for local product app

Public pages (`/`, `/feed`, `/pricing`) work without signing in. `/app/*` and `/onboarding` require a session cookie after sign-up.

### 3. Install & database

From **repo root**:

```bash
npm install
npm run docker:up          # starts Postgres (and full stack)
npm run db:migrate:product # product tables + signal_views/API log + Lemon cols (matches Drizzle)
npm run sprint0:check      # verify connection + tables + signal count
```

### 4. Run

```bash
npm run dev:web    # http://localhost:3001
npm run dev        # internal dashboard http://localhost:3000 (optional)
```

### Optional — dev test login (Enterprise)

Creates or upgrades **`testuser@gmail.com` / `testuser123`** to **Enterprise** (all product entitlements, including API quota and team-tier flags per `plan_entitlements`). Loads `DATABASE_URL` from `.env` and `apps/web/.env.local`. Works even if **`dev:web` is not running** (falls back to direct Postgres inserts with the same Better Auth password hash):

```bash
npm run seed:product-test-user
# same as npm run create-demo-account
```

Override with `WEB_URL`, `DEMO_EMAIL`, `DEMO_PASSWORD`, `DEMO_NAME` if needed.

### 5. Sprint 0 test checklist

| URL | Expected |
|-----|----------|
| `/` | Homepage loads; signal cards or empty state |
| `/feed` | Public signals list |
| `/sign-up` | Email/password sign-up (Better Auth) |
| `/onboarding` | After sign-up, 4-step flow |
| `/app/feed` | Authenticated feed (needs sign-in) |

If `/feed` is empty, run ingestion from the internal app (`npm run dev` → dashboard → Run sweep) or ask your lead for staging `DATABASE_URL`.

## Troubleshooting — Windows / WSL CSS build (`lightningcss`, `@next/swc`)

**Symptom:** `Cannot find module '../lightningcss.win32-x64-msvc.node'` or Next warns that `@next/swc-win32-x64-msvc` was not installed.

**Cause:** Native optional packages were skipped (wrong `npm install` flags, antivirus, blocked download, or a `node_modules` tree copied between Linux and Windows).

**Fix (run in the **same environment** where you start `npm run dev:web`):**

```bat
cd E:\lifeos\signals\LifeOS-Archive
rmdir /s /q node_modules
rmdir /s /q apps\web\node_modules
npm install --include=optional
npm run dev:web
```

Do **not** reuse `node_modules` from WSL paths (`/mnt/e/...`) with Windows-native Node, or vice versa. The repo root `package.json` lists platform optional deps (`lightningcss-*`, `@next/swc-*`) so a clean `npm install` should pull the right `.node` binaries on Windows.

## Sprint 6 — Analytics & referrals

PostHog events (client): `signal.viewed`, `signal.saved`, `onboarding.step_completed`  
PostHog events (server): `signup.completed`, `onboarding.completed`, `plan.upgraded`

Referrals: `/sign-up?ref=USER_ID` stores referrer cookie → linked on sign-up. Lemon Squeezy paid webhook marks referral converted.

```bash
npm run test:sprint6
```

Optional: set `NEXT_PUBLIC_POSTHOG_KEY` in `.env.local` for live event capture.

## Sprint 5 — Reports & newsletter preview

Public report archive at `/reports` and `/reports/[id]` (SEO-friendly, gated for non-Pro).

Newsletter preview: set `RESEND_API_KEY` in `.env.local`, then use **Send preview to my email** under Settings → Newsletter.

```bash
npm run test:sprint5
```

## Sprint 1 — Lemon Squeezy billing

### 1. Lemon Squeezy dashboard

1. Create a store and subscription products: **Starter** ($29), **Pro** ($149), **Team** ($499).
2. Copy each product’s **variant ID** and your store **slug** (subdomain).
3. Settings → Webhooks → add endpoint:
   - **URL:** `https://YOUR_PUBLIC_URL/api/webhooks/lemonsqueezy`
   - **Events:** `subscription_created`, `subscription_updated`, `subscription_expired`, `subscription_cancelled`
   - Copy the **signing secret**

### 2. Environment (`apps/web/.env.local`)

```bash
LEMONSQUEEZY_STORE_SLUG=yourstore
LEMONSQUEEZY_WEBHOOK_SECRET=whsec_...
LEMONSQUEEZY_VARIANT_STARTER=123456
LEMONSQUEEZY_VARIANT_PRO=123457
LEMONSQUEEZY_VARIANT_TEAM=123458
```

Run migration: `npm run db:migrate:lemonsqueezy`

### 3. Local webhooks (ngrok)

```bash
npm run dev:web
ngrok http 3001
```

Set the ngrok HTTPS URL + `/api/webhooks/lemonsqueezy` in Lemon Squeezy. Checkout passes `checkout[custom][user_id]` so webhooks can update the correct profile.

### 4. Verify

```bash
npm run test:sprint1
```

Signed-in users: **Pricing** and **Billing** link to `/api/billing/checkout?plan=…` → Lemon Squeezy checkout. **Manage subscription** uses the customer portal URL from webhooks.

## Sprint 7 — Growth & polish

- Homepage curated samples: `is_public_sample` on `signals` (`npm run db:migrate:public-sample`)
- Public `/feed`: upgrade card after 5th signal, trending clusters sidebar
- Shared watchlists: `/watchlists/shared/[token]` (no auth)
- App feed: keyword + category interest boost

```bash
npm run test:sprint7
```

## Sprint 8 & 9 — Docs & staging QA

- **Docs:** `docs/PhaseB.md` and `docs/product-pages.md` reflect Better Auth + Lemon Squeezy (not Clerk/Stripe).
- **Checklist:** [docs/qa-staging-checklist.md](../docs/qa-staging-checklist.md)
- **Automated regression:** `npm run test:staging` (runs sprint0–7 smoke tests; sprint1 if LS env set)

## Scripts (repo root)

| Command | Description |
|---------|-------------|
| `npm run dev:web` | Product app on :3001 |
| `npm run db:migrate:product` | Apply `drizzle/0005_phase_b_product.sql` |
| `npm run db:migrate:entitlements` | Apply `drizzle/0006_entitlements.sql` |
| `npm run db:migrate:lemonsqueezy` | Apply `drizzle/0007_lemonsqueezy.sql` |
| `npm run db:migrate:public-sample` | Apply `drizzle/0008_public_sample.sql` |
| `npm run db:migrate:entity-trends` | Apply `drizzle/0009_entity_trends.sql` (market entities UI) |
| `npm run test:sprint1` | Webhook + billing column smoke tests |
| `npm run test:sprint3` … `test:sprint7` | Per-sprint smoke tests |
| `npm run test:staging` | Full automated staging regression |
| `npm run sprint0:check` | DB + schema verification |
