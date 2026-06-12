# Staging QA Checklist — LifeOS Signals (`apps/web`)

Use this before promoting a build to staging or production. Product app runs on **port 3001**; internal engine on **3000** (same Postgres).

## Prerequisites

- [ ] `npm install` at repo root
- [ ] Postgres up: `npm run docker:up`
- [ ] Migrations applied:
  - [ ] `npm run db:migrate:product`
  - [ ] `npm run db:migrate:entitlements`
  - [ ] `npm run db:migrate:lemonsqueezy`
  - [ ] `npm run db:migrate:public-sample`
- [ ] `apps/web/.env.local` filled (see `.env.local.example`)
- [ ] Production build: `npm run build -w @lifeos/web`
- [ ] Server: `npm run start -w @lifeos/web` (or `npm run dev:web` for dev-only QA)
- [ ] Automated regression: `npm run test:staging` (all sprint smoke tests)

---

## 1. Public marketing & SEO

| Check | URL | Expected |
|-------|-----|----------|
| Homepage loads | `/` | Hero, stats, up to 5 curated sample signals (`is_public_sample` or top-scored fallback) |
| Public feed | `/feed` | Signals list, category filters, upgrade card after 5th signal, trending clusters sidebar (desktop) |
| Pricing | `/pricing` | Starter / Pro / Team plans, checkout links when LS configured |
| Reports archive | `/reports` | Public list; non-Pro sees gating on detail |
| Report detail | `/reports/[id]` | Renders without 500; Pro content gated appropriately |

---

## 2. Auth & onboarding

| Check | URL | Expected |
|-------|-----|----------|
| Sign up | `/sign-up` | Creates account; redirects to `/onboarding` |
| Sign in | `/sign-in` | Session cookie set; redirects to `/app/feed` or onboarding |
| Middleware | `/app/feed` (logged out) | Redirect to `/sign-in?callbackUrl=...` |
| Onboarding | `/onboarding` | 4 steps; sets persona, interests, watchlist seed, newsletter pref |
| Post-onboarding | `/app/feed` | Personalized feed; operator actions per plan |

---

## 3. Core product (authenticated)

| Area | Checks |
|------|--------|
| **Feed** | Category filter, search, pagination; keyword/category interest boost; daily view limit on Starter |
| **Signal detail** | Related signals, timeline, cluster link, opportunity brief (if table exists), save + add to watchlist |
| **Trends** | Cluster list; `?cluster=id` highlights cluster |
| **Watchlists** | Create, add signals, share link copies `/watchlists/shared/[token]` |
| **Shared watchlist** | `/watchlists/shared/[token]` loads **without** login; read-only cards |
| **Saved** | Save/unsave from detail and list |
| **Settings** | Profile, interests (categories + keywords), newsletter preview (503 without Resend key is OK) |

---

## 4. Billing (Lemon Squeezy)

Skip if `LEMONSQUEEZY_*` not configured; run `npm run test:sprint1` when configured.

| Check | Expected |
|-------|----------|
| Checkout | `/api/billing/checkout?plan=pro` redirects to LS checkout (signed-in) |
| Webhook | `POST /api/webhooks/lemonsqueezy` updates `user_profiles.plan` and `lemon_*` columns |
| Billing UI | **Manage subscription** opens portal URL when present |
| Referral credit | Paid webhook marks referral converted (Sprint 6) |

---

## 5. API & entitlements

| Check | Expected |
|-------|----------|
| `npm run test:sprint3` | Daily caps, watchlist limits, API key gating |
| `GET /api/v1/signals` | 401 without key; 200 with valid Pro API key |
| Operator actions | Hidden/blurred for Starter on feed and public pages |

---

## 6. Analytics & referrals (optional)

PostHog and Resend are optional for deploy.

| Check | Expected |
|-------|----------|
| `npm run test:sprint6` | Referral capture + claim flow |
| PostHog | Events only sent when `NEXT_PUBLIC_POSTHOG_KEY` set |

---

## 7. Regression commands (automated)

Run from repo root with server on `:3001`:

```bash
npm run sprint0:check
npm run test:sprint0-2
npm run test:sprint3
npm run test:sprint4
npm run test:sprint5
npm run test:sprint6
npm run test:sprint7
# Optional when Lemon Squeezy env is set:
npm run test:sprint1
```

Or one command:

```bash
npm run test:staging
```

---

## 8. Manual smoke (5 minutes)

1. Sign up as new user → complete onboarding → see feed with interests applied.
2. Open a signal → save → confirm on `/app/saved`.
3. Create watchlist → share → open share URL in incognito.
4. Visit `/feed` logged out → confirm upgrade CTA and sidebar clusters.
5. (If billing configured) Upgrade flow from pricing → return to billing settings.

---

## Sign-off

| Role | Name | Date | Build / commit |
|------|------|------|----------------|
| Dev | | | |
| QA | | | |
