# Phase B — Productization

> **Implementation (2026):** The product app (`apps/web`) ships with **Better Auth** (email/password) and **Lemon Squeezy** billing—not Clerk or Stripe. Profile columns use `lemon_*` fields (`drizzle/0007_lemonsqueezy.sql`). Webhook: `POST /api/webhooks/lemonsqueezy`. Shared watchlists: `/watchlists/shared/[token]` (public, no session).

## B0. Positioning (Lock This Before Writing Any Code)

**One-liner:** "AI market intelligence for operators."

**What you sell:** Decision advantage. The ability to act on what's happening in AI before it becomes obvious.

**What you are not:** AI newsletter. AI news feed. Signal aggregator. Research tool.

**Buyer ranking:**
1. Agencies selling AI services — need weekly client-facing intelligence and positioning material
2. Founders building AI-adjacent products — need timing, gap identification, competitive reads
3. Solo investors/angels — need structured signal-to-implication synthesis for deal evaluation

---

## B1. Tech Stack

| Concern | Choice | Reason |
|---|---|---|
| Auth | **Better Auth** | Email/password in-product; shares `user` table with internal engine. Session cookie middleware on `/app/*`. |
| Billing | **Lemon Squeezy** | Hosted checkout, customer portal URL from webhooks, HMAC-signed events. Merchant of record. |
| Transactional email | **Resend** | Already in Phase A. React Email templates. |
| Subscriber email | **Resend Broadcast** or **Loops** | Managed service when you have subscribers. No containers. |
| Analytics | **PostHog Cloud** | Don't self-host at launch. Use their cloud tier — you want funnel data on day one. |
| Public frontend | **Next.js App Router** in `/apps/web` | Separate from internal TanStack Start dashboard. Share DB schema via `/packages/db`. Deploy to Vercel. |

### Repo structure after Phase B

```
/apps
  /internal       -- existing TanStack Start internal dashboard
  /web            -- new Next.js public product

/packages
  /db             -- shared Drizzle schema + client
  /prompts        -- prompt templates
  /email          -- React Email templates

/services
  /synthesis-worker
  /temporal-worker

/infrastructure
  /docker-compose.yml
```

---

## B2. New Database Tables

```sql
CREATE TABLE user_profiles (
  user_id text PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  persona text NOT NULL DEFAULT 'founder',
  plan text NOT NULL DEFAULT 'trial',
  lemon_customer_id text,
  lemon_subscription_id text,
  lemon_subscription_status text,
  lemon_portal_url text,
  trial_ends_at timestamptz,
  onboarding_completed boolean DEFAULT false,
  api_key text UNIQUE,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE user_interests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  kind text NOT NULL,    -- 'category' | 'keyword' | 'company' | 'source'
  value text NOT NULL,
  created_at timestamptz DEFAULT now(),
  UNIQUE(user_id, kind, value)
);

CREATE TABLE watchlists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  name text NOT NULL,
  is_shared boolean DEFAULT false,
  share_token text UNIQUE,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE watchlist_items (
  watchlist_id uuid REFERENCES watchlists(id) ON DELETE CASCADE,
  signal_id uuid REFERENCES signals(id) ON DELETE CASCADE,
  added_at timestamptz DEFAULT now(),
  PRIMARY KEY (watchlist_id, signal_id)
);

CREATE TABLE saved_signals (
  user_id text REFERENCES "user"(id) ON DELETE CASCADE,
  signal_id uuid REFERENCES signals(id) ON DELETE CASCADE,
  saved_at timestamptz DEFAULT now(),
  PRIMARY KEY (user_id, signal_id)
);

CREATE TABLE plan_entitlements (
  plan text PRIMARY KEY,
  max_watchlists integer,
  signals_per_day integer,
  delayed_hours integer,
  has_operator_actions boolean,
  has_opportunity_scores boolean,
  has_team_features boolean,
  has_api_access boolean,
  has_exports boolean
);

INSERT INTO plan_entitlements VALUES
  ('trial',      2,    50,   0,  true,  true,  false, false, true),
  ('starter',    1,    50,   24, false, false, false, false, false),
  ('pro',        null, null, 0,  true,  true,  false, true,  true),
  ('team',       null, null, 0,  true,  true,  true,  true,  true),
  ('enterprise', null, null, 0,  true,  true,  true,  true,  true);

CREATE TABLE referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id text NOT NULL REFERENCES "user"(id),
  referred_id text NOT NULL REFERENCES "user"(id),
  credited_at timestamptz,
  created_at timestamptz DEFAULT now(),
  UNIQUE(referred_id)
);
```

---

## B3. Public Product Pages

### Marketing Homepage (`/`)

Above the fold: "AI market intelligence for operators." + "Start Free Trial" + "View Live Feed"

Sections:
1. Hero
2. **Sample signals** (3-5 real signals, partial blur on premium fields) — most important conversion element
3. Proof (signals tracked, sources monitored, weeks of history)
4. "Why it exists" — compression + interpretation angle
5. Feature highlights
6. Pricing preview
7. Footer

### Live Sample Feed (`/feed`)

20-30 real signals. No auth required. SEO layer + trust builder.

Each signal shows: headline, category, signal strength bar, summary, "why it matters" (1 sentence).

Blurred: operator actions, full implications, opportunity score.

"Unlock full analysis" on each blurred section. This is your primary conversion mechanic.

### Auth (`/sign-in`, `/sign-up`)

Better Auth email/password (`AuthForm`). Aliases `/login` and `/signup` redirect to sign-in/up. Post-signup redirect to `/onboarding`.

### Onboarding (`/onboarding`)

4 steps, under 2 minutes:

1. **Confirm role** → writes `user_profiles.persona`
2. **Select interests** → writes to `user_interests`
3. **First watchlist** → auto-created, pre-populated with 5 matching signals
4. **Newsletter preference** → daily / weekly / skip

On completion: `user_profiles.onboarding_completed = true`. PostHog: `onboarding.completed`.

### Main Feed (`/app/feed`)

Left sidebar: Feed, Watchlists, Trends, Reports, Saved, Settings.

Signal card:
```
[Category]  [Signal strength ██████░░ 82]  [2 hours ago]

Headline text

Summary: two sentences.

WHY IT MATTERS
One sentence — always visible.

OPERATOR ACTION  [Pro]
"For Founders: [specific action based on persona]"

[Save]  [Share]  [Full analysis →]
```

Personalization: filter by `user_interests`, frame by `user_profiles.persona`.

Gating: Trial = full Pro for 7 days. Starter = 50/day, 24hr delay, no operator actions. Pro = everything.

### Signal Detail (`/app/signals/[id]`)

```
HEADLINE
Source | Published | Category | Signal Strength: 87

EXECUTIVE SUMMARY

WHY IT MATTERS

OPERATOR ACTIONS
  Founder:    [action]
  Investor:   [action]
  Agency:     [action]

STRATEGIC IMPLICATIONS

SECOND-ORDER EFFECTS

RELATED SIGNALS (from Qdrant nearest-neighbor)

RELATED TRENDS (cluster membership + momentum)

TIMELINE (same source/category, last 30 days)
```

### Trends (`/app/trends`)

Internal trends page reskinned for product. Cluster cards with momentum, signal velocity sparklines, prediction narratives. "Follow this trend" → watchlist item.

### Reports (`/app/reports`)

Published content items. Newsletter archive browsable without auth (SEO). Full article gated to paid plans.

### Watchlists (`/app/watchlists`)

Create, name, curate. Team plan: share watchlists. Plan limits enforced server-side.

### Settings (`/app/settings`)

Tabs: Profile | Interests | Newsletter | Billing | API

Billing tab: current plan + **Manage subscription** → `lemon_portal_url` from webhooks. Upgrades via `/api/billing/checkout?plan=starter|pro|team` → Lemon Squeezy checkout.

API tab (Pro+): generate API key, shown once then masked.

### Pricing (`/pricing`)

| | Starter | Pro | Team | Enterprise |
|---|---|---|---|---|
| **Price** | $29/mo | $149/mo | $499/mo | Custom |
| **Signals** | 50/day, 24hr delay | Real-time, unlimited | Real-time, unlimited | Custom |
| **Operator Actions** | — | ✓ | ✓ | ✓ |
| **Watchlists** | 1 | Unlimited | Unlimited + Shared | Custom |
| **API Access** | — | ✓ | ✓ | ✓ |
| **Seats** | 1 | 1 | Up to 10 | Custom |

7-day free trial on Pro. No permanent free tier.

### Admin Panel (`/admin`)

Lives in the internal TanStack Start app. Operator role only. Not linked from public site.

- User management (list, plan, impersonate)
- Signal moderation (public sample flag, hide spam)
- Source controls (enable/disable ingest)
- Newsletter preview + send
- Cost tracker (`agent_runs.cost_usd` by day/model)
- PostHog embed for conversion funnel

---

## B4. Billing

Lemon Squeezy webhook handler at `/api/webhooks/lemonsqueezy` (HMAC `X-Signature`):

| Event | Action |
|---|---|
| `subscription_created` | Set `user_profiles.plan` from variant ID or `custom_data.plan`; store `lemon_*` IDs and portal URL |
| `subscription_updated` | Update plan + status; refresh portal URL |
| `subscription_cancelled` / `subscription_expired` | Downgrade to `starter` when no longer active |

Checkout passes `checkout[custom][user_id]` and `checkout[custom][plan]` so webhooks can update the correct profile. See `apps/web/src/lib/lemonsqueezy.ts`.

Entitlement check (always server-side, never client-side):

```typescript
export async function checkEntitlement(
  userId: string,
  feature: keyof PlanEntitlement
): Promise<boolean> {
  const profile = await db.query.userProfiles.findFirst({
    where: eq(userProfiles.userId, userId)
  });
  const plan = profile?.plan ?? 'trial';
  if (plan === 'trial' && profile?.trialEndsAt && profile.trialEndsAt < new Date()) {
    return false; // trial expired
  }
  const entitlement = await db.query.planEntitlements.findFirst({
    where: eq(planEntitlements.plan, plan)
  });
  return Boolean(entitlement?.[feature]);
}
```

---

## B5. API (Pro+)

```
GET  /api/v1/signals         ?limit= &category= &since= &persona=
GET  /api/v1/signals/:id
GET  /api/v1/trends
GET  /api/v1/watchlists
GET  /api/v1/watchlists/:id/signals
POST /api/v1/watchlists/:id/items
GET  /api/v1/reports         ?type=newsletter
```

Auth: `Authorization: Bearer <api_key>`. Rate limited per plan.

---

## B6. Content Flywheel

1. **Newsletter archive** at `/app/reports` — all past editions, SEO-indexed, no auth needed
2. **Sample newsletter on homepage** — first 2 sections visible, rest gated
3. **LinkedIn posts link back** — each generated post includes a link to the signal detail page
4. **Referral program** — unique link per user, successful conversion = 1 free month each
5. **"Powered by LifeOS Signals"** on Starter exports, opt-out for Pro+

---

## B7. Analytics (PostHog, from day one)

```
signup.completed              { persona, referral_source }
onboarding.step_completed     { step_number }
onboarding.completed          { persona, time_seconds }
signal.viewed                 { signal_id, category, plan }
signal.operator_action_seen   { signal_id, persona, plan }
signal.saved                  { signal_id }
watchlist.created             { name }
newsletter.opened             { edition_date, persona }
newsletter.link_clicked       { edition_date, signal_id }
trial.started                 { persona }
trial.converted               { plan, days_into_trial }
trial.expired_no_convert      { persona, signals_viewed }
plan.upgraded                 { from, to }
api.called                    { endpoint, plan }
```

Primary funnel: `signup → onboarding_complete → first_signal_viewed → trial_start → payment`

---

## B8. GTM Launch Sequence

### Phase B1 — Conversion Infrastructure (2-3 weeks)
- Marketing homepage with real sample signals
- Better Auth
- Lemon Squeezy billing + webhook handler
- Onboarding flow
- Main feed with plan gating

### Phase B2 — Product Depth (2-3 weeks)
- Signal detail page
- Watchlists
- Personalized feed (interests + persona)
- Newsletter delivery via Resend
- PostHog instrumented

### Phase B3 — Distribution Engine (2-3 weeks)
- Public sample feed (SEO)
- Newsletter archive (SEO)
- API access (Pro)
- Referral program
- Team workspace (shared watchlists)

### Phase B4 — Launch (1-2 weeks)
- Soft launch: 20-30 hand-selected operators
- Gather feedback, fix friction
- Public launch: X, LinkedIn, AI communities, founder/agency groups
- Product Hunt

---

# Summary: Build Order

## Phase A (~3 weeks)

1. Remove Ghost, ghost-db, Listmonk, MailHog from docker-compose
2. Update LiteLLM config: API-only models, proper aliases, no Ollama
3. Build `weekly_signal_selections` table + `POST /select` with diversity constraints
4. Wire all generation to canonical selection
5. Add persona to `system_config`, inject into all generation prompts
6. Add Resend for newsletter preview send + cost alerts
7. Add 3 new n8n workflows (selection, duplicate detection, cost alert)
8. Home: pipeline status, cost widget, pending approvals CTA, velocity chart
9. Signals: weekly set badges, add/remove from set buttons
10. Content: remove Ghost/Listmonk, add persona selector, canonical signals audit, wire debate scores
11. Agents: debate transcript viewer, cost breakdown table
12. Archive: wire CSV export

## Phase B (~8 weeks)

1. Extract `packages/db` shared schema
2. Set up `/apps/web` (Next.js + Better Auth)
3. Add product DB tables: user_profiles, user_interests, watchlists, plan_entitlements, referrals
4. Lemon Squeezy billing + webhook handler
5. Marketing homepage (with blurred sample signals)
6. Pricing page
7. Onboarding flow
8. Main feed (personalized, gated)
9. Signal detail page
10. Watchlists
11. Newsletter delivery via Resend
12. PostHog on all key events
13. Public sample feed (SEO)
14. Newsletter archive (SEO)
15. API access (Pro)
16. Referral program
17. Team workspace
18. Soft launch → public launch

---

# What Stays Internal Forever

- synthesis-worker routes and agent architecture
- Debate graph, agent prompts, scoring logic
- Signal composite scoring formula and weights
- Source reliability engine
- Prompt templates and versioning system
- LangGraph state and Temporal workflow definitions
- Qdrant collection structure and similarity thresholds
- Cluster prediction models

Users experience: "This system knows what matters."
They never see how it decides.
