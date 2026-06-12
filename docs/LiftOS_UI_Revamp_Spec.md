
# LiftOS UI/UX Revamp Specification
**Reference Inspiration:** Internal designer reference (`reference2.png`)  
**Goal:** Transform the current LiftOS experience into a cleaner operational dashboard that feels faster, more premium, more trustworthy, and easier to scan for high-frequency users.

---

# 1. High-Level Product Direction

The reference image succeeds because it creates:

- Clear visual hierarchy
- Strong action visibility
- Low cognitive load
- Enterprise-grade spacing
- Consistent card grouping
- Focused CTA placement
- Fast scanability
- Calm neutral surfaces with selective accent usage

The current LiftOS experience should evolve toward:

- “AI Operating System” instead of “feed website”
- Workspace-oriented navigation
- Task/action driven layout
- Cleaner state separation
- Reduced visual noise
- Stronger information density without clutter
- Better decision-making UX

---

# 2. Core Layout Changes

## Current Problems
- Buttons compete equally for attention
- Too many disconnected action areas
- Inconsistent spacing rhythm
- Weak grouping between controls and content
- Feed-style layouts reduce perceived product quality
- Important actions visually blend into secondary actions

---

# 3. Global Layout System

## New App Shell

### Left Sidebar (Persistent)
Width: `240px`

Structure:
1. Logo + workspace selector
2. Primary navigation
3. Divider
4. Resource/navigation secondary group
5. Usage/progress area
6. User profile footer

### Sidebar Styling
- Background: soft off-white (`#FAFBFC`)
- Border-right: `1px solid #E7ECF2`
- Active nav item:
  - soft blue background
  - left accent bar
  - icon filled
  - medium font weight
- Hover state:
  - subtle tinted background
  - no heavy shadows

### Sidebar Spacing
- 8px vertical item spacing
- 12px item padding
- 10px icon gap
- 20px section gap

---

# 4. Top Navigation Bar Redesign

## Replace Current Header Structure

### New Header Layout
| Left | Center | Right |
|---|---|---|
| Breadcrumb + page title | Global search | Notifications + profile |

### Search Bar
The reference image uses search as a passive utility, not a dominant element.

#### Styling
- Height: `40px`
- Rounded corners: `10px`
- Background: `#F4F7FA`
- No hard border
- Search icon muted gray

### Right Actions
Only keep:
- Notifications
- Workspace/team switcher
- User avatar

Avoid:
- Too many icon buttons
- Floating actions
- Unlabeled icons

---

# 5. Button System Revamp (MOST IMPORTANT)

This is the biggest improvement opportunity.

---

# 6. Button Hierarchy Rules

## Tier 1 — Primary CTA
Used only ONCE per screen.

Examples:
- Run Pipeline
- Generate Report
- Deploy Agent
- Create Watchlist

### Styling
- Dark navy or black background
- White text
- Height: `40px`
- Horizontal padding: `18–22px`
- Border radius: `10px`
- Medium weight font
- Subtle hover lift

### Placement
Always:
- top-right of content header
OR
- bottom-right of forms

NEVER inline randomly inside cards.

---

## Tier 2 — Secondary Buttons

Examples:
- Schedule
- Configure
- Edit
- Duplicate

### Styling
- White background
- Soft border
- Text only OR icon + text
- Lower contrast than primary CTA

### Placement
Grouped beside primary CTA.

---

## Tier 3 — Ghost Actions

Examples:
- Share
- View details
- Bookmark
- Export

### Styling
- No border
- Transparent background
- Gray text
- Appear only on hover where possible

---

# 7. Eliminate These Button Problems

## Remove:
- Floating isolated buttons
- Multiple competing accent colors
- Colored buttons inside every card
- Icon-only mystery actions
- Full-width buttons unless onboarding/auth
- Excessive shadows

## Replace With:
- Contextual action groups
- Overflow menus (`...`)
- Hover actions
- Sticky action headers

---

# 8. Content Card Redesign

The reference image succeeds because every content block behaves like a modular workspace panel.

---

# 9. New Card System

## Card Base
- Background: white
- Radius: `14px`
- Border: `1px solid #EEF2F6`
- No harsh shadow
- Internal padding: `18px`

### Hover
- Border slightly darkens
- Tiny elevation
- No glow effects

---

# 10. Card Header Structure

Every major card should follow:

| Left | Right |
|---|---|
| Icon + title + metadata | Actions |

### Metadata
Use muted text:
- last updated
- status
- created by
- processing state

---

# 11. Dashboard Redesign

## Current Dashboard Issues
- Information likely stacked linearly
- Weak prioritization
- Limited operational feel

## New Dashboard Structure

### Section 1 — Operational Header
Contains:
- Workspace title
- Pipeline status
- Last run state
- Primary CTA

### Section 2 — Active Pipelines Grid
2-column desktop layout.

Each pipeline card shows:
- Status badge
- Trigger type
- Last execution
- Quick actions
- Progress state

### Section 3 — Recent Outputs
Card grid similar to reference.

### Section 4 — Analytics Snapshot
Compact KPI row:
- Signals processed
- Accuracy
- Active watchlists
- AI runs today

### Section 5 — Activity Feed
Slim right-side column or lower section.

---

# 12. Signal Feed Redesign

The signal feed should feel like a professional intelligence terminal.

---

# 13. Signal Card Structure

## Current Likely Issue
Cards probably feel social-media-like.

## New Structure

### Left
- Signal source icon
- Confidence score indicator

### Center
- Title
- Summary
- Metadata row
- Tags

### Right
- Quick actions
- Save
- Expand
- Priority state

---

# 14. Signal Density Improvements

### Reduce:
- Excessive whitespace
- Large thumbnails
- Huge titles

### Increase:
- Structured metadata
- Compact actionable rows
- Scan efficiency

---

# 15. Table Design Overhaul

The reference image uses tables extremely effectively.

## New Table Rules

### Row Height
`52–58px`

### Headers
- uppercase optional
- muted gray
- semibold
- sticky on scroll

### Row Hover
Soft background tint only.

### Actions
Hidden until hover.

---

# 16. Status Badge System

Create unified badges.

## Success
- Light green background
- Dark green text

## Running
- Light blue background
- Dark blue text

## Failed
- Light red background
- Dark red text

## Draft
- Gray background
- Dark gray text

Never use saturated neon colors.

---

# 17. Typography System

## Headings
Use:
- Inter
- Geist
- SF Pro
- Manrope

### Sizes
- Page title: `28px`
- Section title: `18px`
- Card title: `15–16px`

---

## Body Text
- Base: `14px`
- Metadata: `12px`
- Line-height: `1.5`

---

# 18. Spacing System

Use consistent spacing scale only:

- 4
- 8
- 12
- 16
- 20
- 24
- 32

Avoid random spacing values.

---

# 19. Color System

## Base Palette
### Background
`#F6F8FB`

### Surface
`#FFFFFF`

### Border
`#E8EDF3`

### Primary
`#0F172A`

### Accent
`#1D4ED8`

### Muted Text
`#6B7280`

---

# 20. Dark Mode Strategy

Do NOT invert everything.

Use:
- charcoal surfaces
- softer borders
- slightly reduced contrast

Avoid:
pure black backgrounds.

---

# 21. Watchlists Page Redesign

## New Layout
### Top
- Watchlist title
- Filters
- Add signal CTA

### Main Area
Two-column layout:
- Left = signal stream
- Right = contextual insights

---

# 22. Reports Page Redesign

Reports should feel premium and export-ready.

## Add:
- Summary header
- AI confidence
- Source count
- Export dropdown
- Sticky TOC sidebar

---

# 23. Onboarding Flow Revamp

Current onboarding likely asks too much visually.

## Improve By:
- one action per screen
- progress indicator
- large whitespace
- fewer fields
- illustrated empty states

---

# 24. Pricing Page Improvements

## Replace:
feature overload

## With:
- clear tier comparison
- use-case framing
- ROI messaging
- operational outcomes

---

# 25. Navigation Improvements

## Add:
- breadcrumb navigation
- recent pages
- command palette (`CMD + K`)
- saved filters
- pinned dashboards

---

# 26. Microinteractions

## Add:
- hover transitions
- smooth loading skeletons
- button press feedback
- animated progress states

## Remove:
- bouncing animations
- flashy movement
- excessive motion

---

# 27. Empty States

Every empty state should include:
- explanation
- recommended next action
- CTA

Never leave blank white containers.

---

# 28. Responsive Behavior

## Desktop
Prioritize operational density.

## Tablet
Collapse side panels.

## Mobile
Use bottom navigation for primary routes.

---

# 29. Component Standardization

Create reusable primitives:

- AppShell
- PageHeader
- SectionCard
- ActionBar
- StatusBadge
- MetricCard
- DataTable
- EmptyState
- PrimaryButton
- SecondaryButton
- GhostButton

No page-specific button styling.

---

# 30. UX Priorities by Importance

## Highest Priority
1. Button hierarchy
2. Spacing consistency
3. Card redesign
4. Operational layout
5. Navigation clarity

## Medium Priority
6. Motion
7. Dark mode
8. Microinteractions

## Lower Priority
9. Decorative visuals
10. Gradients
11. Marketing polish

---

# 31. Implementation Strategy

## Phase 1
Foundation
- spacing
- typography
- buttons
- colors
- layout shell

## Phase 2
Core app pages
- dashboard
- signals
- reports
- watchlists

## Phase 3
Advanced UX
- command palette
- animations
- personalization
- saved layouts

---

# 32. Final Design Direction

The app should ultimately feel like:

- Linear
- Notion AI
- Vercel dashboard
- Retool
- Stripe Dashboard
- Modern enterprise AI tooling

NOT:
- Crypto dashboard clutter
- Social feed UI
- Marketing-heavy SaaS
- Over-designed Dribbble concept

---

# 33. Immediate Action Items for Engineering

## Replace ALL buttons using:
- Primary
- Secondary
- Ghost hierarchy

## Create:
- global spacing tokens
- unified card component
- standardized header
- reusable action bar

## Refactor:
- page-level layouts into operational panels
- feed pages into structured intelligence tables
- dashboard into modular workspace

---

# 34. Success Criteria

The redesign is successful when:
- users can identify the primary action in under 2 seconds
- the interface feels calmer
- information density increases without clutter
- operational workflows require fewer clicks
- the app feels enterprise-grade
- users trust the platform more immediately
