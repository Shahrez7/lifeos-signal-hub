# LifeOS Signals — Product Pages Specification

All pages in the public-facing product app (`/apps/web`). Covers purpose, layout, components, data sources, gating logic, and key interactions for every route.

> **Implemented stack:** **Better Auth** at `/sign-in` and `/sign-up` (not Clerk). **Lemon Squeezy** for checkout and subscription webhooks (not Stripe). Public shared watchlists at `/watchlists/shared/[token]` (legacy `/app/watchlists/shared/...` redirects).

---

## Page Index

### Public (no auth required)
1. `/` — Marketing Homepage
2. `/feed` — Live Sample Feed
3. `/pricing` — Pricing
4. `/sign-in` — Login (`/login` redirects here)
5. `/sign-up` — Sign Up (`/signup` redirects here)

### Onboarding (auth required, pre-completion)
6. `/onboarding` — Onboarding Flow

### App (auth + onboarding complete required)
7. `/app/feed` — Main Intelligence Feed
8. `/app/signals/[id]` — Signal Detail
9. `/app/trends` — Trend Landscape
10. `/app/reports` — Reports & Newsletter Archive
11. `/app/reports/[id]` — Report Detail
12. `/app/watchlists` — Watchlists
13. `/app/watchlists/[id]` — Watchlist Detail
14. `/app/saved` — Saved Signals
15. `/app/settings` — Settings
16. `/app/settings/profile` — Profile Settings
17. `/app/settings/interests` — Interests & Tracking
18. `/app/settings/newsletter` — Newsletter Preferences
19. `/app/settings/billing` — Billing & Plan
20. `/app/settings/api` — API Access

### Shared / Utility
21. `/app/watchlists/shared/[token]` — Shared Watchlist (read-only, no auth required)
22. `/invite/[token]` — Team Invite Accept

---

## 1. Marketing Homepage (`/`)

**Purpose:** Explain the value proposition in under 10 seconds. Establish signal quality as credible. Drive trial signups.

**Auth:** Not required.

### Layout

**Hero section**
- Headline: "AI market intelligence for operators."
- Subtext: "LifeOS Signals monitors models, startups, infrastructure, GTM patterns, and emerging opportunities — distilled into actionable intelligence so you can move first."
- Two CTAs side by side: "Start Free Trial" (primary, → `/sign-up`) and "View Live Feed" (secondary, → `/feed`)
- No image or illustration — the signals below are the proof

**Live sample signals (3–5 cards)**
- Real signals pulled from the DB (`is_public_sample = true` flag, or top-scored signals from last 7 days)
- Each card shows: headline, category badge, signal strength bar, summary (2 sentences), "Why it matters" (1 sentence)
- Operator Actions section visible but blurred with a lock icon — "Unlock with Pro"
- Clicking any blurred section → modal with "Start Free Trial" CTA
- This is the most important section on the page. It is proof, not decoration.

**Proof bar**
- 3–4 numbers: signals tracked this week, sources monitored, weeks of continuous coverage, categories covered
- Pull live from DB or hardcode until volume is meaningful

**"Why we exist" section**
- Short copy block: AI moves faster than any operator can track alone. Most people are reacting. We help you move first.
- Not a features list — a positioning statement

**Feature highlights (3 columns)**
- Signal Feed: curated intelligence, not noise
- Operator Actions: what to do, not just what happened
- Watchlists: track what matters to you specifically

**Pricing preview**
- 3 plan cards (Starter, Pro, Team) with top-line differentiators only
- "Start Free Trial" CTA on Pro card
- Link to full `/pricing` page

**Footer**
- Links: Feed, Pricing, Login, API Docs
- No social links until launch

---

## 2. Live Sample Feed (`/feed`)

**Purpose:** Let people see signal quality before signing up. SEO layer. Primary shareability surface.

**Auth:** Not required.

### Layout

**Header**
- "This week's signals" headline with current week date range
- "Start Free Trial" CTA — persistent in top right
- Category filter tabs: All | Infrastructure | Agents | LLMs | OSS | Enterprise
- No search (search is a product feature, not marketing)

**Signal list**
- 20–30 real signals, most recent first or ordered by composite score
- Each signal card:
  - Category badge + signal strength bar (0–100, shown as a visual bar not a number)
  - Headline (full, always visible)
  - Source name + published timestamp
  - Summary: 2 sentences (always visible)
  - "Why it matters": 1 sentence (always visible)
  - **Blurred section** — "Operator Actions" with a frosted overlay and lock icon: "Available on Pro — Start Free Trial"
  - **Blurred section** — "Strategic Implications" with same treatment
  - Save / Share buttons disabled with tooltip "Sign in to save signals"

**Upgrade nudge (after 5th signal)**
- Inline card between signals: "You're viewing the public feed. Pro subscribers see operator actions, opportunity scores, and real-time signals." → "Start Free Trial"

**Sidebar (desktop)**
- "Trending this week" — top 3 cluster names with signal count
- "Most saved this week" — top 5 signal headlines (counts only, no detail)
- "Start Free Trial" sticky CTA

### Data
- Signals: top-scored from `signals` JOIN `signal_scores` for current week, `duplicate_of IS NULL`
- Analyses: `why_it_matters` from `analyses` table (infrastructure/strategic dimensions)
- No operator actions, no persona framing — those are product features

---

## 3. Pricing (`/pricing`)

**Purpose:** Convert visitors who want specifics before signing up. Handle objections through feature clarity.

**Auth:** Not required.

### Layout

**Header**
- "Simple, transparent pricing."
- Subtext: "7-day free trial on Pro. No credit card required. Cancel anytime."

**Plan comparison table**

| | Starter | Pro | Team | Enterprise |
|---|---|---|---|---|
| Price | $29/mo | $149/mo | $499/mo | Custom |
| Signals | 50/day, 24hr delay | Real-time, unlimited | Real-time, unlimited | Custom |
| Operator Actions | — | ✓ | ✓ | ✓ |
| Opportunity Scores | — | ✓ | ✓ | ✓ |
| Watchlists | 1 | Unlimited | Unlimited + Shared | Custom |
| Newsletter | Basic weekly | Persona-framed | Team digest | Custom |
| Exports | — | ✓ | ✓ | ✓ |
| API Access | — | ✓ | ✓ | ✓ |
| Seats | 1 | 1 | Up to 10 | Custom |
| CTA | Get Starter | Start Free Trial | Start Free Trial | Contact Us |

- Pro column visually highlighted as "Most Popular"
- Annual pricing toggle: show 20% discount

**FAQ section**
- What counts as a signal?
- What is a 24-hour delay?
- What are Operator Actions?
- Can I switch plans?
- What happens after the trial?

**Bottom CTA**
- "Still not sure? View the live feed first." → `/feed`

---

## 4. Login (`/sign-in`)

**Purpose:** Return users sign in.

**Auth:** Not required (redirects authenticated users to `/app/feed`).

### Layout

- Better Auth email/password form (`AuthForm`, mode `sign-in`), centered card
- "Don't have an account? Start free trial" → `/sign-up`
- No marketing copy — just the form

---

## 5. Sign Up (`/sign-up`)

**Purpose:** New user account creation. Capture persona at the start.

**Auth:** Not required (redirects authenticated users to `/app/feed`).

### Layout

- Better Auth email/password form (`AuthForm`, mode `sign-up`), centered card
- Optional `?ref=USER_ID` or `?invite=TOKEN` query params (referral / team invite)
- After account creation: auto-redirect to `/onboarding` (not `/app/feed`)
- "Already have an account? Sign in" → `/sign-in`

---

## 6. Onboarding (`/onboarding`)

**Purpose:** Personalize the product for the user before they see any content. Without this, the feed is generic. Completion rate is a critical metric.

**Auth:** Required. Redirects to `/app/feed` if `user_profiles.onboarding_completed = true`.

### Layout

Progress indicator at top: Step 1 of 4. Linear flow, no skipping.

**Step 1 — Confirm your role**

"How do you primarily use AI intelligence?"

Six role cards with icon + label + one-line description:
- **Founder** — "Building products or companies in or around AI"
- **Investor** — "Evaluating deals, tracking market movements"
- **Agency** — "Selling AI services or strategy to clients"
- **Enterprise** — "Deploying or evaluating AI inside an organization"
- **Developer** — "Building with AI APIs and open-source tools"
- **Researcher** — "Studying AI trends, capabilities, or implications"

Single select. Writes to `user_profiles.persona`. This controls all operator action framing going forward.

"Continue →"

**Step 2 — What do you want to track?**

"Select the areas most relevant to your work."

Category checkboxes (multi-select):
- Infrastructure & Compute
- LLM Models & Capabilities
- AI Agents & Automation
- Open Source Ecosystem
- Enterprise Adoption
- Funding & Market Moves
- GTM & Distribution Patterns
- Research & Benchmarks

Plus a free-text field: "Any specific companies, tools, or topics?" (comma-separated, writes to `user_interests` as `kind: 'keyword'`).

Minimum 1 selection required to continue. Writes to `user_interests`.

"Continue →"

**Step 3 — Your first watchlist**

"We've set up your first watchlist based on your interests."

Shows auto-created watchlist name (e.g. "Founder Intelligence" based on persona) with 5 pre-populated signals matching their category selections. Each signal shown as a small card — headline + category badge.

User can rename the watchlist inline. Option to add more signals later.

"Looks good →"

**Step 4 — How do you want updates?**

"How often should we send your intelligence digest?"

Three options (single select):
- **Daily** — Top signals every morning at [time picker, defaults to 8am]
- **Weekly** — Full briefing every Monday morning
- **Skip for now** — I'll check the feed manually

Writes to a newsletter preference (frequency + time) in `user_profiles`.

"Go to my feed →" — sets `user_profiles.onboarding_completed = true`, redirects to `/app/feed`

PostHog event: `onboarding.completed` with persona + interests count + newsletter preference.

---

## 7. Main Feed (`/app/feed`)

**Purpose:** The core product experience. Personalized, real-time intelligence feed. Where users spend most of their time.

**Auth:** Required. Redirects to `/onboarding` if not completed.

### Layout

**Left sidebar (persistent across all `/app/*` pages)**
- User avatar + plan badge
- Navigation:
  - Feed (active)
  - Watchlists
  - Trends
  - Reports
  - Saved
  - Settings
- "Upgrade to Pro" CTA at bottom if on Starter plan

**Main content area**

Top bar:
- "Your Feed" heading
- Filter row: All | [user's selected categories] | + Add filter
- Sort: Most Recent / Highest Score
- Search bar (Meilisearch — searches across title, summary, full text)

Signal cards (infinite scroll or paginated):

```
┌─────────────────────────────────────────────────────┐
│ [Infrastructure]  [████████░░ 84]  2 hours ago       │
│                                                       │
│ Headline of the signal goes here                      │
│                                                       │
│ Summary: Two sentences explaining what happened and   │
│ what the key development is.                          │
│                                                       │
│ WHY IT MATTERS                                        │
│ One sentence — always visible to all users.           │
│                                                       │
│ OPERATOR ACTION  🔒 Pro                               │
│ "For Founders: [specific action text]"               │
│                                                       │
│ [🔖 Save]  [↗ Share]  [Full analysis →]              │
└─────────────────────────────────────────────────────┘
```

Personalization:
- Signals filtered by user's `user_interests` categories and keywords
- If no interests set, show all signals ordered by score
- Operator Actions framed by `user_profiles.persona`

Plan gating:
- **Trial**: full Pro access for 7 days, countdown banner showing days remaining
- **Starter**: signals shown with 24hr delay, operator actions section replaced with "Available on Pro" CTA, limited to 50 signals/day
- **Pro+**: everything, real-time

**Right panel (desktop, collapsible)**
- "Trending this week" — top 3 active clusters with momentum indicator
- "In your watchlists" — recent additions to user's watchlists
- "You might have missed" — 2-3 high-scored signals outside user's interest categories

### Data
- Signals: filtered by `user_interests`, ordered by score or recency, `duplicate_of IS NULL`
- Operator actions: generated per persona from `analyses` table + persona framing engine
- Starter delay: `WHERE published_at < now() - interval '24 hours'`

---

## 8. Signal Detail (`/app/signals/[id]`)

**Purpose:** Full intelligence report for a single signal. This page is where the product justifies its price. Every section should feel like it was written by a knowledgeable analyst.

**Auth:** Required. Public signals accessible at `/feed/[id]` with gating — no app auth needed for that version.

### Layout

**Breadcrumb:** Feed → [Category] → Signal

**Header block**
- Headline (full)
- Source name + link, published timestamp, category badge
- Signal strength score (shown as a prominent number: "Signal Strength: 87 / 100")
- Save button, Share button, "Add to watchlist" dropdown

**Executive Summary**
- 2–3 sentences. From `analyses` table (synthesized across dimensions).
- Always visible to all users.

**Why It Matters**
- 3–5 sentences. From `analyses.strategic` + `analyses.economic` dimensions.
- Always visible.

**Operator Actions** [Pro]
- Shown as a tabbed or accordion view per persona
- Active tab = user's own persona (highlighted)
- Other personas collapsed behind "See [Investor / Agency / Enterprise] view"
- Each action: 2–4 sentences of specific, actionable framing
- Generated from persona framing engine at read time (cached per signal+persona pair)
- Gated: Starter sees a blurred block with "Available on Pro"

**Strategic Implications** [Pro]
- From `analyses.strategic` dimension
- Bullet points or short paragraphs

**Second-Order Effects** [Pro]
- From `analyses.long_term` + `analyses.ecosystem` dimensions
- What happens 6–18 months from now if this signal is directionally correct

**Opportunity Score** [Pro]
- Visual score card: 0–100
- Subscores: Market Timing, Novelty, Strategic Weight, Infrastructure Relevance
- 1-sentence rationale per subscore

**Related Signals**
- 4–5 signals from Qdrant nearest-neighbor query on this signal's embedding
- Shown as compact cards: headline + category + score
- Always visible (discovery feature, not gated)

**Related Trends**
- Which clusters this signal belongs to
- Cluster name + momentum indicator (rising/stable/fading)
- "Follow this trend" → adds to watchlist
- Always visible

**Timeline**
- Other signals from the same source or category in the last 30 days
- Shown as a compact chronological list
- "See full history" → filtered feed view
- Always visible

---

## 9. Trend Landscape (`/app/trends`)

**Purpose:** Macro view of what's moving in the AI ecosystem. Shows cluster-level intelligence rather than individual signals. Helps users understand the shape of the week, not just individual events.

**Auth:** Required.

### Layout

**Header**
- "What's moving this week" heading
- Week selector (browse historical weeks)

**Trend cluster grid**
- Cards for each active cluster from `clusters` table
- Each card:
  - Cluster name (BERTopic generated, editable by operator)
  - Momentum badge: 🔺 Rising / ➡ Stable / 🔻 Fading (from `cluster_history` momentum calculation)
  - Signal count this week vs last week
  - Signal velocity sparkline (12-week history)
  - Top 3 signal headlines from this cluster this week
  - "Follow this trend" button → creates watchlist item for this cluster keyword
- Sorted by momentum (rising first)

**Emerging signals sidebar**
- Signals that don't fit existing clusters well (outliers from BERTopic)
- These are potentially early signals of new trends
- Label: "Unclustered this week — possibly emerging"

**Prediction strip** [Pro]
- 2–3 one-sentence trend predictions generated from `cluster_predictions` table
- Label: "Based on current momentum, watch for..."
- Gated on Pro

---

## 10. Reports & Newsletter Archive (`/app/reports`)

**Purpose:** Browse and read all generated intelligence reports — newsletters, research articles, LinkedIn article-length pieces. The archive proves consistency and quality over time.

**Auth:** Not required for newsletter archive (SEO). Full articles gated to paid plans.

### Layout

**Tabs:** Newsletters | Research Articles | All

**Filter row:** Category | Date range | Search

**Report cards**
- Title
- Type badge: Newsletter / Research / Article
- Week/date
- Preview: first 2 sentences of executive summary
- Word count or read time
- "Read →" link

**For newsletters specifically:**
- First 2 sections visible without auth
- Remaining 5 sections blurred: "Full briefing available on Pro"
- "Subscribe to weekly newsletter" CTA for non-subscribers

**For research articles:**
- Full content gated to Pro+
- Abstract/executive summary always visible

---

## 11. Report Detail (`/app/reports/[id]`)

**Purpose:** Read a full intelligence report — newsletter edition or research article.

**Auth:** Required for full content. Abstract accessible without auth.

### Layout for Newsletter

```
WEEK OF [DATE]
XArchiv Weekly Intelligence Brief

━━━━━━━━━━━━━━━━━━━━━━━━━━━

FRONTIER SIGNALS
[Content from newsletter section]

INFRASTRUCTURE SHIFTS
[Content]

OPEN SOURCE RADAR
[Content]

AGENT ECOSYSTEM
[Content]

ENTERPRISE MOVES
[Content]

FOUNDER OPPORTUNITIES
[Content]

THESIS UPDATE
[Content]

━━━━━━━━━━━━━━━━━━━━━━━━━━━
Signals used in this edition: [list of linked signal headlines]
```

- Each signal headline in "Signals used" links to `/app/signals/[id]`
- "Share this edition" button generates a public read-only link
- "Download PDF" [Pro] — formatted export

### Layout for Research Article

- Title, author (system), date, read time
- Executive Summary (always visible)
- Full article body (Pro+)
- Sources: linked signal list at the bottom
- Related trends
- "Export as Markdown" [Pro]

---

## 12. Watchlists (`/app/watchlists`)

**Purpose:** Overview of all user watchlists. Entry point to creating and managing tracked topics.

**Auth:** Required.

### Layout

**Header**
- "Your Watchlists" heading
- "New Watchlist" button (disabled with tooltip if Starter plan limit reached)
- Plan limit indicator for Starter: "1 of 1 watchlists used — Upgrade for unlimited"

**Watchlist cards (grid)**
- Watchlist name
- Signal count
- Last updated timestamp
- 3 most recent signal headlines as preview
- Shared badge if `is_shared = true`
- "Open →" link

**Empty state**
- "You haven't created any watchlists yet."
- "Create your first watchlist" CTA

---

## 13. Watchlist Detail (`/app/watchlists/[id]`)

**Purpose:** View and manage a specific watchlist. See all signals tracked in it.

**Auth:** Required (owner). Read-only public version at `/app/watchlists/shared/[token]`.

### Layout

**Header**
- Watchlist name (editable inline)
- Signal count, created date
- "Share" button (generates `share_token`, copies link) [Team plan]
- "Delete watchlist" in overflow menu

**Add to watchlist bar**
- Search field: "Add signals, companies, or topics..."
- Searches Meilisearch for signals and keywords
- Selecting a result adds it to the watchlist immediately

**Signal list**
- Same card format as main feed
- "Remove from watchlist" button on each card
- Sorted by date added (most recent first) by default, sortable by score

**Activity summary (sidebar)**
- New signals matching this watchlist's topics this week
- Momentum: are signals in this watchlist trending up or down?

---

## 14. Saved Signals (`/app/saved`)

**Purpose:** All signals the user has bookmarked across the product.

**Auth:** Required.

### Layout

- Same feed layout as `/app/feed`
- Signals ordered by save date (most recent first)
- "Remove from saved" button on each card
- Filter by category
- "Export saved signals as CSV" button [Pro]

**Empty state**
- "No saved signals yet. Hit the bookmark icon on any signal to save it here."

---

## 15. Settings — Root (`/app/settings`)

**Purpose:** Settings landing page. Redirects to first tab or shows tab navigation.

**Auth:** Required.

### Layout

- Left tab navigation (persistent across all settings pages):
  - Profile
  - Interests
  - Newsletter
  - Billing
  - API (shown only if Pro+, grayed with upgrade prompt if not)
- Content area on the right

Default: redirects to `/app/settings/profile`

---

## 16. Settings — Profile (`/app/settings/profile`)

**Purpose:** Edit personal info and persona.

### Fields

- Display name (text input)
- Email (read-only from Better Auth session)
- Role / Persona (same 6-option selector as onboarding) — changing this re-frames all operator actions going forward
- Notification preferences: browser notifications on/off
- Timezone (for newsletter delivery time)
- Delete account (destructive, confirmation modal)

---

## 17. Settings — Interests (`/app/settings/interests`)

**Purpose:** Manage what the feed shows. The personalization layer.

### Layout

**Categories section**
- Same checkboxes as onboarding step 2
- Currently selected shown as checked
- Changes take effect immediately on next feed load

**Keywords & companies section**
- List of current tracked keywords/companies as removable tags
- Add new: text input with add button
- Each tag shows kind badge: keyword / company / source

**"Your feed is currently showing signals matching:"**
- Summary of active filters: "3 categories + 5 keywords"

---

## 18. Settings — Newsletter (`/app/settings/newsletter`)

**Purpose:** Control newsletter delivery frequency, timing, and persona framing.

### Fields

**Frequency**
- Daily / Weekly / Off (radio select)

**Day + time** (shown only if Weekly)
- Day of week dropdown
- Time picker (30-minute increments)

**Persona mode for newsletter**
- Same persona selector — can be different from feed persona
- "Use same as my feed" checkbox (default on)
- Explanation: "Your newsletter will frame all signals through the lens of [persona]"

**Preview**
- "Send me a preview" button — triggers a one-off send to registered email via Resend

**Unsubscribe**
- "Stop all newsletter emails" link — sets frequency to Off

---

## 19. Settings — Billing (`/app/settings/billing`)

**Purpose:** View current plan, manage subscription, upgrade or downgrade.

### Layout

**Current plan card**
- Plan name + price
- Next billing date
- Trial days remaining (if on trial) with countdown
- Usage summary: signals viewed today (for Starter), watchlists used

**Manage subscription**
- "Manage subscription" → `lemon_portal_url` from Lemon Squeezy webhooks (new tab)
- Lemon Squeezy customer portal handles payment method and cancellation

**Upgrade prompt (Starter / Trial)**
- Plan comparison showing what they'd unlock on Pro
- "Upgrade to Pro — $149/mo" CTA → `/api/billing/checkout?plan=pro` → Lemon Squeezy hosted checkout

**Referral section**
- Unique referral link
- "Share your link. When someone signs up and becomes a paying member, you both get 1 month free."
- Copy link button
- Count: "X people referred, Y converted"

---

## 20. Settings — API (`/app/settings/api`)

**Purpose:** Manage API access for programmatic signal consumption. Pro+ only.

**Shown as:** Locked tab with upgrade prompt for Starter users.

### Layout

**API key section**
- Current key: shown masked (`sk_live_••••••••••••••••`)
- "Reveal" button — shows once per session, then re-masks
- "Regenerate key" — invalidates old key, confirmation modal
- Key generated on first visit if none exists

**Usage stats**
- Requests today / this month
- Rate limit: shown as X / Y requests per hour
- Usage by endpoint (simple table)

**Quick start**
- Code snippet showing a basic API call with the user's key pre-filled
- Link to full API docs (`/docs/api`)

**Available endpoints summary**
- Brief list of what's accessible via API: signals, trends, watchlists, reports

---

## 21. Shared Watchlist (`/app/watchlists/shared/[token]`)

**Purpose:** Read-only public view of a shared watchlist. Accessible without auth. Used for team sharing and as a shareability surface.

**Auth:** Not required.

### Layout

- "Shared by [user display name]" header
- Watchlist name + description
- Signal list (read-only, no save/remove buttons)
- "Save this watchlist to your account" CTA → `/sign-up`
- Signals shown with full headlines and summaries, operator actions blurred: "Sign up to see operator actions"
- No edit controls

---

## 22. Team Invite Accept (`/invite/[token]`)

**Purpose:** Accept a team workspace invitation.

**Auth:** Not required initially — user may need to create an account first.

### Layout

- "You've been invited to join [Workspace Name]"
- Inviter name + plan context ("Team plan — up to 10 seats")
- "Accept invitation" button
  - If not logged in: → `/sign-up?invite=TOKEN`, then auto-accept on completion (future)
  - If logged in: → accept immediately, redirect to `/app/feed`
- "Decline" link

---

## Plan Gating Summary

All gating enforced server-side via `checkEntitlement()`. Never on client only.

| Feature | Trial (7d) | Starter | Pro | Team | Enterprise |
|---|---|---|---|---|---|
| Real-time signals | ✓ | — (24hr delay) | ✓ | ✓ | ✓ |
| Signals per day | Unlimited | 50 | Unlimited | Unlimited | Unlimited |
| Operator Actions | ✓ | — | ✓ | ✓ | ✓ |
| Opportunity Scores | ✓ | — | ✓ | ✓ | ✓ |
| Watchlists | 2 | 1 | Unlimited | Unlimited | Unlimited |
| Shared watchlists | — | — | — | ✓ | ✓ |
| Newsletter (persona-framed) | ✓ | Basic only | ✓ | ✓ | ✓ |
| Exports (CSV, PDF, MD) | ✓ | — | ✓ | ✓ | ✓ |
| API access | — | — | ✓ | ✓ | ✓ |
| Team seats | 1 | 1 | 1 | Up to 10 | Custom |

---

## Navigation Structure

```
Public
├── /                          Marketing homepage
├── /feed                      Live sample feed
├── /pricing                   Pricing page
├── /sign-in                   Login
├── /sign-up                   Sign up
├── /login, /signup            Redirect to sign-in/up

Pre-app
└── /onboarding                4-step onboarding flow

App (authenticated)
├── /app/feed                  Main intelligence feed
├── /app/signals/[id]          Signal detail
├── /app/trends                Trend landscape
├── /app/reports               Reports & newsletter archive
├── /app/reports/[id]          Report detail
├── /app/watchlists            Watchlists overview
├── /app/watchlists/[id]       Watchlist detail
├── /app/saved                 Saved signals
└── /app/settings
    ├── /profile               Profile & persona
    ├── /interests             Feed personalization
    ├── /newsletter            Newsletter preferences
    ├── /billing               Plan & billing
    └── /api                   API keys (Pro+)

Shared / utility
├── /watchlists/shared/[token]       Public watchlist view (read-only)
├── /app/watchlists/shared/[token]   Redirect → /watchlists/shared/…
└── /invite/[token]                  Team invite accept
```

---

## Redirect Logic

| Condition | Redirect |
|---|---|
| Authenticated user hits `/` | Stay on `/` (marketing page, no auto-redirect) |
| Authenticated user hits `/sign-in` or `/sign-up` | → `/app/feed` (or `/onboarding` if incomplete) |
| Authenticated user, onboarding incomplete, hits any `/app/*` | → `/onboarding` |
| Unauthenticated user hits any `/app/*` | → `/sign-in?callbackUrl=[original_path]` |
| Trial expired user hits gated feature | Show upgrade modal inline, no redirect |
| Starter user hits Pro feature | Show upgrade prompt inline, no redirect |
