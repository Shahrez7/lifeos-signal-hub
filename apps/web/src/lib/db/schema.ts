import {
  pgTable, pgEnum, text, boolean, integer, real, numeric,
  jsonb, timestamp, uuid, unique,
} from "drizzle-orm/pg-core";
import { customType } from "drizzle-orm/pg-core";

const vector = customType<{ data: number[]; driverData: string; config: { dimensions?: number } }>({
  dataType(config) {
    return (config as any)?.dimensions ? `vector(${(config as any).dimensions})` : "vector";
  },
});

const timestamptz = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

// ── Better Auth (shared with internal app, same Postgres) ───────────────────
export const user = pgTable("user", {
  id:            text("id").primaryKey(),
  name:          text("name").notNull(),
  email:         text("email").notNull().unique(),
  emailVerified: boolean("emailVerified").notNull().default(false),
  image:         text("image"),
  createdAt:     timestamp("createdAt").notNull().defaultNow(),
  updatedAt:     timestamp("updatedAt").notNull().defaultNow(),
});

export const session = pgTable("session", {
  id:        text("id").primaryKey(),
  expiresAt: timestamp("expiresAt").notNull(),
  token:     text("token").notNull().unique(),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  updatedAt: timestamp("updatedAt").notNull().defaultNow(),
  ipAddress: text("ipAddress"),
  userAgent: text("userAgent"),
  userId:    text("userId").notNull().references(() => user.id, { onDelete: "cascade" }),
});

export const account = pgTable("account", {
  id:                   text("id").primaryKey(),
  accountId:            text("accountId").notNull(),
  providerId:           text("providerId").notNull(),
  userId:               text("userId").notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken:          text("accessToken"),
  refreshToken:         text("refreshToken"),
  idToken:              text("idToken"),
  accessTokenExpiresAt: timestamp("accessTokenExpiresAt"),
  refreshTokenExpiresAt: timestamp("refreshTokenExpiresAt"),
  scope:                text("scope"),
  password:             text("password"),
  createdAt:            timestamp("createdAt").notNull().defaultNow(),
  updatedAt:            timestamp("updatedAt").notNull().defaultNow(),
});

export const verification = pgTable("verification", {
  id:         text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value:      text("value").notNull(),
  expiresAt:  timestamp("expiresAt").notNull(),
  createdAt:  timestamp("createdAt").defaultNow(),
  updatedAt:  timestamp("updatedAt").defaultNow(),
});

// ── Enums ────────────────────────────────────────────────────────────────────
export const signalCategoryEnum = pgEnum("signal_category", ["Infrastructure", "Agents", "OSS", "Enterprise", "LLMs", "Uncategorized"]);
export const clusterMomentumEnum = pgEnum("cluster_momentum", ["rising", "stable", "fading"]);
export const contentTypeEnum = pgEnum("content_type", ["newsletter", "linkedin_post", "linkedin_article", "research_article", "x_post"]);
export const contentStatusEnum = pgEnum("content_status", ["pending", "generating", "ready", "published", "failed"]);
export const analysisDimensionEnum = pgEnum("analysis_dimension", [
  "infrastructure", "enterprise", "coordination", "automation", "economic",
  "opportunity", "strategic", "risk", "long_term", "ecosystem",
]);

// ── Read-only signal tables ───────────────────────────────────────────────────
export const sources = pgTable("sources", {
  id:   uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  url:  text("url").notNull(),
});

export const signals = pgTable("signals", {
  id:          uuid("id").primaryKey().defaultRandom(),
  sourceId:    uuid("source_id").references(() => sources.id),
  title:       text("title").notNull(),
  url:         text("url"),
  summaryRaw:  text("summary_raw"),
  category:    signalCategoryEnum("category").notNull().default("Uncategorized"),
  publishedAt: timestamptz("published_at"),
  ingestedAt:  timestamptz("ingested_at").notNull().defaultNow(),
  duplicateOf:     uuid("duplicate_of"),
  embedding:       vector("embedding", { dimensions: 1536 }),
  isPublicSample:  boolean("is_public_sample").notNull().default(false),
  entityAssignedAt: timestamptz("entity_assigned_at"),
});

export const signalScores = pgTable("signal_scores", {
  id:        uuid("id").primaryKey().defaultRandom(),
  signalId:  uuid("signal_id").notNull().references(() => signals.id),
  scorer:    text("scorer").notNull(),
  score:     integer("score").notNull(),
  rationale: text("rationale"),
});

export const analyses = pgTable("analyses", {
  id:        uuid("id").primaryKey().defaultRandom(),
  signalId:  uuid("signal_id").notNull().references(() => signals.id),
  dimension: analysisDimensionEnum("dimension").notNull(),
  body:      text("body").notNull(),
});

export const clusters = pgTable("clusters", {
  id:          uuid("id").primaryKey().defaultRandom(),
  label:       text("label").notNull(),
  weekIso:     text("week_iso").notNull(),
  momentum:    clusterMomentumEnum("momentum").notNull().default("stable"),
  velocityPct: integer("velocity_pct").notNull().default(0),
  signalCount: integer("signal_count").notNull().default(0),
  description: text("description"),
  createdAt:   timestamptz("created_at").notNull().defaultNow(),
});

export const clusterSignals = pgTable("cluster_signals", {
  clusterId: uuid("cluster_id").notNull().references(() => clusters.id),
  signalId:  uuid("signal_id").notNull().references(() => signals.id),
  distance:  real("distance"),
});

export const opportunities = pgTable("opportunities", {
  id:                   uuid("id").primaryKey().defaultRandom(),
  title:                text("title").notNull(),
  technology:           text("technology"),
  marketSizeEstimate:   text("market_size_estimate"),
  keyRisks:             jsonb("key_risks").notNull().default([]),
  comparableCompanies:  jsonb("comparable_companies").notNull().default([]),
  sourceSignalIds:      jsonb("source_signal_ids").notNull().default([]),
  weekIso:              text("week_iso"),
  score:                integer("score"),
  status:               text("status").notNull().default("draft"),
  createdAt:            timestamptz("created_at").notNull().defaultNow(),
});

export const clusterPredictions = pgTable("cluster_predictions", {
  id:              uuid("id").primaryKey().defaultRandom(),
  clusterId:       uuid("cluster_id").notNull().references(() => clusters.id),
  weekIso:         text("week_iso").notNull(),
  projectedGrowth: numeric("projected_growth", { precision: 6, scale: 2 }),
  confidence:      numeric("confidence", { precision: 4, scale: 3 }),
  narrativeText:   text("narrative_text"),
});

export const contentItems = pgTable("content_items", {
  id:          uuid("id").primaryKey().defaultRandom(),
  type:        contentTypeEnum("type").notNull(),
  title:       text("title").notNull(),
  status:      contentStatusEnum("status").notNull().default("pending"),
  bodyMd:      text("body_md"),
  bodyHtml:    text("body_html"),
  weekIso:     text("week_iso"),
  featured:    boolean("featured").notNull().default(false),
  createdAt:   timestamptz("created_at").notNull().defaultNow(),
  publishedAt: timestamptz("published_at"),
});

export const weeklySignalSelections = pgTable("weekly_signal_selections", {
  id:       uuid("id").primaryKey().defaultRandom(),
  weekIso:  text("week_iso").notNull(),
  signalId: uuid("signal_id").notNull().references(() => signals.id),
});

// ── Entity trends (memberships + analytics) ─────────────────────────────────
export const entityNodes = pgTable("entity_nodes", {
  id:             uuid("id").primaryKey().defaultRandom(),
  name:           text("name").notNull().unique(),
  normalizedKey:  text("normalized_key").notNull().unique(),
  kind:           text("kind").notNull(),
  meta:           jsonb("meta").notNull().default({}),
  createdAt:      timestamptz("created_at").notNull().defaultNow(),
});

export const signalEntityMemberships = pgTable("signal_entity_memberships", {
  signalId:   uuid("signal_id").notNull().references(() => signals.id, { onDelete: "cascade" }),
  entityId:   uuid("entity_id").notNull().references(() => entityNodes.id, { onDelete: "cascade" }),
  role:       text("role").notNull(),
  confidence: real("confidence"),
  assignedAt: timestamptz("assigned_at").notNull().defaultNow(),
}, (t) => [unique().on(t.signalId, t.entityId, t.role)]);

export const entityWeekStats = pgTable("entity_week_stats", {
  id:          uuid("id").primaryKey().defaultRandom(),
  entityId:    uuid("entity_id").notNull().references(() => entityNodes.id, { onDelete: "cascade" }),
  weekIso:     text("week_iso").notNull(),
  signalCount: integer("signal_count").notNull().default(0),
  avgScore:    numeric("avg_score", { precision: 5, scale: 2 }),
  updatedAt:   timestamptz("updated_at").notNull().defaultNow(),
}, (t) => [unique().on(t.entityId, t.weekIso)]);

export const entityRollups = pgTable("entity_rollups", {
  id:                     uuid("id").primaryKey().defaultRandom(),
  entityId:               uuid("entity_id").notNull().references(() => entityNodes.id, { onDelete: "cascade" }),
  weekIso:                text("week_iso").notNull(),
  summaryMd:              text("summary_md").notNull(),
  model:                  text("model"),
  signalCountSnapshotted: integer("signal_count_snapshotted"),
  generatedAt:            timestamptz("generated_at").notNull().defaultNow(),
}, (t) => [unique().on(t.entityId, t.weekIso)]);

// ── Phase B product tables ────────────────────────────────────────────────────
export const userProfiles = pgTable("user_profiles", {
  userId:                   text("user_id").primaryKey(),
  persona:                  text("persona").notNull().default("founder"),
  plan:                     text("plan").notNull().default("trial"),
  trialEndsAt:              timestamptz("trial_ends_at"),
  onboardingCompleted:      boolean("onboarding_completed").notNull().default(false),
  apiKey:                   text("api_key").unique(),
  newsletterFrequency:      text("newsletter_frequency").notNull().default("weekly"),
  lemonCustomerId:          text("lemon_customer_id"),
  lemonSubscriptionId:      text("lemon_subscription_id"),
  lemonSubscriptionStatus:  text("lemon_subscription_status"),
  lemonPortalUrl:           text("lemon_portal_url"),
  createdAt:                timestamptz("created_at").notNull().defaultNow(),
});

export const userInterests = pgTable("user_interests", {
  id:        uuid("id").primaryKey().defaultRandom(),
  userId:    text("user_id").notNull(),
  kind:      text("kind").notNull(),
  value:     text("value").notNull(),
  createdAt: timestamptz("created_at").notNull().defaultNow(),
}, (t) => [unique().on(t.userId, t.kind, t.value)]);

export const watchlists = pgTable("watchlists", {
  id:         uuid("id").primaryKey().defaultRandom(),
  userId:     text("user_id").notNull(),
  name:       text("name").notNull(),
  isShared:   boolean("is_shared").notNull().default(false),
  shareToken: text("share_token").unique(),
  createdAt:  timestamptz("created_at").notNull().defaultNow(),
});

export const watchlistItems = pgTable("watchlist_items", {
  watchlistId: uuid("watchlist_id").notNull().references(() => watchlists.id, { onDelete: "cascade" }),
  signalId:    uuid("signal_id").notNull().references(() => signals.id, { onDelete: "cascade" }),
  addedAt:     timestamptz("added_at").notNull().defaultNow(),
}, (t) => [unique().on(t.watchlistId, t.signalId)]);

export const savedSignals = pgTable("saved_signals", {
  userId:   text("user_id").notNull(),
  signalId: uuid("signal_id").notNull().references(() => signals.id, { onDelete: "cascade" }),
  savedAt:  timestamptz("saved_at").notNull().defaultNow(),
}, (t) => [unique().on(t.userId, t.signalId)]);

export const planEntitlements = pgTable("plan_entitlements", {
  plan:                 text("plan").primaryKey(),
  maxWatchlists:        integer("max_watchlists"),
  signalsPerDay:        integer("signals_per_day"),
  delayedHours:         integer("delayed_hours").notNull().default(0),
  hasOperatorActions:   boolean("has_operator_actions").notNull().default(false),
  hasOpportunityScores: boolean("has_opportunity_scores").notNull().default(false),
  hasTeamFeatures:      boolean("has_team_features").notNull().default(false),
  hasApiAccess:         boolean("has_api_access").notNull().default(false),
  hasExports:           boolean("has_exports").notNull().default(false),
});

export const referrals = pgTable("referrals", {
  id:         uuid("id").primaryKey().defaultRandom(),
  referrerId: text("referrer_id").notNull(),
  referredId: text("referred_id").notNull().unique(),
  creditedAt: timestamptz("credited_at"),
  createdAt:  timestamptz("created_at").notNull().defaultNow(),
});

export const signalViews = pgTable("signal_views", {
  userId:   text("user_id").notNull(),
  signalId: uuid("signal_id").notNull().references(() => signals.id, { onDelete: "cascade" }),
  viewDate: text("view_date").notNull(),
  viewedAt: timestamptz("viewed_at").notNull().defaultNow(),
}, (t) => [unique().on(t.userId, t.signalId, t.viewDate)]);

export const apiRequestLog = pgTable("api_request_log", {
  id:          uuid("id").primaryKey().defaultRandom(),
  userId:      text("user_id").notNull(),
  endpoint:    text("endpoint").notNull(),
  requestedAt: timestamptz("requested_at").notNull().defaultNow(),
});
