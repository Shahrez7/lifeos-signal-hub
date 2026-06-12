import {
  pgTable, pgEnum, text, boolean, integer, real, numeric,
  jsonb, timestamp, uuid, unique,
} from "drizzle-orm/pg-core";
import { customType } from "drizzle-orm/pg-core";

// pgvector support — Phase 2 populates embeddings
const vector = customType<{ data: number[]; driverData: string; config: { dimensions?: number } }>({
  dataType(config) {
    return (config as { dimensions?: number } | undefined)?.dimensions
      ? `vector(${(config as { dimensions: number }).dimensions})`
      : "vector";
  },
});

// Timezone-aware timestamp helper (maps to TIMESTAMPTZ in PG)
const timestamptz = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

// ============ BETTER AUTH TABLES ============
// Column names are camelCase to match Better Auth's Drizzle adapter defaults.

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
  id:          text("id").primaryKey(),
  expiresAt:   timestamp("expiresAt").notNull(),
  token:       text("token").notNull().unique(),
  createdAt:   timestamp("createdAt").notNull().defaultNow(),
  updatedAt:   timestamp("updatedAt").notNull().defaultNow(),
  ipAddress:   text("ipAddress"),
  userAgent:   text("userAgent"),
  userId:      text("userId").notNull().references(() => user.id, { onDelete: "cascade" }),
});

export const account = pgTable("account", {
  id:                    text("id").primaryKey(),
  accountId:             text("accountId").notNull(),
  providerId:            text("providerId").notNull(),
  userId:                text("userId").notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken:           text("accessToken"),
  refreshToken:          text("refreshToken"),
  idToken:               text("idToken"),
  accessTokenExpiresAt:  timestamp("accessTokenExpiresAt"),
  refreshTokenExpiresAt: timestamp("refreshTokenExpiresAt"),
  scope:                 text("scope"),
  password:              text("password"),
  createdAt:             timestamp("createdAt").notNull().defaultNow(),
  updatedAt:             timestamp("updatedAt").notNull().defaultNow(),
});

export const verification = pgTable("verification", {
  id:         text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value:      text("value").notNull(),
  expiresAt:  timestamp("expiresAt").notNull(),
  createdAt:  timestamp("createdAt").defaultNow(),
  updatedAt:  timestamp("updatedAt").defaultNow(),
});

// ============ ENUMS ============
export const appRoleEnum       = pgEnum("app_role",          ["admin", "operator", "viewer"]);
export const sourceKindEnum    = pgEnum("source_kind",       ["arxiv", "github", "rss", "hackernews", "openalex"]);
export const signalCategoryEnum = pgEnum("signal_category",  ["Infrastructure", "Agents", "OSS", "Enterprise", "LLMs", "Uncategorized"]);
export const clusterMomentumEnum = pgEnum("cluster_momentum",["rising", "stable", "fading"]);
export const analysisDimensionEnum = pgEnum("analysis_dimension", [
  "infrastructure","enterprise","coordination","automation","economic",
  "opportunity","strategic","risk","long_term","ecosystem",
]);
export const contentTypeEnum   = pgEnum("content_type",      ["newsletter", "linkedin_post", "linkedin_article", "research_article", "x_post"]);
export const contentStatusEnum = pgEnum("content_status",    ["pending", "generating", "ready", "published", "failed"]);
export const runStatusEnum     = pgEnum("run_status",        ["pending", "running", "success", "failed"]);

// ============ DOMAIN TABLES ============

export const userRoles = pgTable("user_roles", {
  id:        uuid("id").primaryKey().defaultRandom(),
  userId:    text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  role:      appRoleEnum("role").notNull(),
  createdAt: timestamptz("created_at").notNull().defaultNow(),
}, (t) => [unique().on(t.userId, t.role)]);

export const sources = pgTable("sources", {
  id:        uuid("id").primaryKey().defaultRandom(),
  kind:      sourceKindEnum("kind").notNull(),
  name:      text("name").notNull(),
  url:       text("url").notNull(),
  config:    jsonb("config").notNull().default({}),
  enabled:   boolean("enabled").notNull().default(true),
  lastRunAt: timestamptz("last_run_at"),
  createdAt: timestamptz("created_at").notNull().defaultNow(),
});

export const signals = pgTable("signals", {
  id:          uuid("id").primaryKey().defaultRandom(),
  sourceId:    uuid("source_id").references(() => sources.id, { onDelete: "set null" }),
  externalId:  text("external_id"),
  title:       text("title").notNull(),
  url:         text("url"),
  summaryRaw:  text("summary_raw"),
  category:    signalCategoryEnum("category").notNull().default("Uncategorized"),
  publishedAt: timestamptz("published_at"),
  ingestedAt:  timestamptz("ingested_at").notNull().defaultNow(),
  embeddedAt:  timestamptz("embedded_at"),
  contentHash: text("content_hash").notNull().unique(),
  embedding:   vector("embedding", { dimensions: 1536 }),
  duplicateOf: uuid("duplicate_of").references((): any => signals.id, { onDelete: "set null" }),
  raw:         jsonb("raw").notNull().default({}),
  entityAssignedAt: timestamptz("entity_assigned_at"),
});

export const signalScores = pgTable("signal_scores", {
  id:        uuid("id").primaryKey().defaultRandom(),
  signalId:  uuid("signal_id").notNull().references(() => signals.id, { onDelete: "cascade" }),
  scorer:    text("scorer").notNull(),
  score:     integer("score").notNull(),
  rationale: text("rationale"),
  scoredAt:  timestamptz("scored_at").notNull().defaultNow(),
}, (t) => [unique().on(t.signalId, t.scorer)]);

export const clusters = pgTable("clusters", {
  id:          uuid("id").primaryKey().defaultRandom(),
  label:       text("label").notNull(),
  weekIso:     text("week_iso").notNull(),
  momentum:    clusterMomentumEnum("momentum").notNull().default("stable"),
  velocityPct: integer("velocity_pct").notNull().default(0),
  signalCount: integer("signal_count").notNull().default(0),
  prevCount:   integer("prev_count").notNull().default(0),
  centroid:    jsonb("centroid"),
  description: text("description"),
  createdAt:   timestamptz("created_at").notNull().defaultNow(),
}, (t) => [unique().on(t.label, t.weekIso)]);

export const clusterSignals = pgTable("cluster_signals", {
  clusterId: uuid("cluster_id").notNull().references(() => clusters.id, { onDelete: "cascade" }),
  signalId:  uuid("signal_id").notNull().references(() => signals.id, { onDelete: "cascade" }),
  distance:  real("distance"),
});

export const analyses = pgTable("analyses", {
  id:        uuid("id").primaryKey().defaultRandom(),
  signalId:  uuid("signal_id").notNull().references(() => signals.id, { onDelete: "cascade" }),
  dimension: analysisDimensionEnum("dimension").notNull(),
  body:      text("body").notNull(),
  model:     text("model"),
  createdAt: timestamptz("created_at").notNull().defaultNow(),
}, (t) => [unique().on(t.signalId, t.dimension)]);

export const contentItems = pgTable("content_items", {
  id:          uuid("id").primaryKey().defaultRandom(),
  type:        contentTypeEnum("type").notNull(),
  title:       text("title").notNull(),
  status:      contentStatusEnum("status").notNull().default("pending"),
  bodyMd:      text("body_md"),
  bodyHtml:    text("body_html"),
  meta:        jsonb("meta").notNull().default({}),
  weekIso:     text("week_iso"),
  featured:    boolean("featured").notNull().default(false),
  createdBy:   text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt:   timestamptz("created_at").notNull().defaultNow(),
  updatedAt:   timestamptz("updated_at").notNull().defaultNow(),
  publishedAt: timestamptz("published_at"),
});

export const contentSources = pgTable("content_sources", {
  contentId: uuid("content_id").notNull().references(() => contentItems.id, { onDelete: "cascade" }),
  signalId:  uuid("signal_id").notNull().references(() => signals.id, { onDelete: "cascade" }),
  weight:    real("weight").notNull().default(1.0),
});

export const contentVersions = pgTable("content_versions", {
  id:         uuid("id").primaryKey().defaultRandom(),
  contentId:  uuid("content_id").notNull().references(() => contentItems.id, { onDelete: "cascade" }),
  bodyMd:     text("body_md"),
  bodyHtml:   text("body_html"),
  versionNum: integer("version_num").notNull().default(1),
  createdAt:  timestamptz("created_at").notNull().defaultNow(),
});

export const agentRuns = pgTable("agent_runs", {
  id:              uuid("id").primaryKey().defaultRandom(),
  workflow:        text("workflow").notNull(),
  step:            text("step").notNull(),
  status:          runStatusEnum("status").notNull().default("pending"),
  parentRunId:     uuid("parent_run_id"),
  input:           jsonb("input"),
  output:          jsonb("output"),
  model:           text("model"),
  latencyMs:       integer("latency_ms"),
  costUsd:         numeric("cost_usd", { precision: 10, scale: 6 }),
  error:           text("error"),
  promptVersionId: uuid("prompt_version_id"),
  createdAt:       timestamptz("created_at").notNull().defaultNow(),
});

export const evaluationMetrics = pgTable("evaluation_metrics", {
  id:                     uuid("id").primaryKey().defaultRandom(),
  weekIso:                text("week_iso").notNull().unique(),
  avgScoreBeforeDebate:   numeric("avg_score_before_debate", { precision: 5, scale: 2 }),
  avgScoreAfterDebate:    numeric("avg_score_after_debate",  { precision: 5, scale: 2 }),
  pctSkippedAdversarial:  numeric("pct_skipped_adversarial", { precision: 5, scale: 2 }),
  commonCritiquePatterns: jsonb("common_critique_patterns").notNull().default([]),
  createdAt:              timestamptz("created_at").notNull().defaultNow(),
});

export const promptVersions = pgTable("prompt_versions", {
  id:         uuid("id").primaryKey().defaultRandom(),
  promptName: text("prompt_name").notNull(),
  bodyText:   text("body_text").notNull(),
  versionNum: integer("version_num").notNull().default(1),
  createdAt:  timestamptz("created_at").notNull().defaultNow(),
});

// ============ PHASE 5 TABLES ============

export const clusterHistory = pgTable("cluster_history", {
  id:          uuid("id").primaryKey().defaultRandom(),
  clusterId:   uuid("cluster_id").notNull().references(() => clusters.id, { onDelete: "cascade" }),
  weekIso:     text("week_iso").notNull(),
  signalCount: integer("signal_count").notNull().default(0),
  avgScore:    numeric("avg_score", { precision: 5, scale: 2 }),
  topKeywords: jsonb("top_keywords").notNull().default([]),
  createdAt:   timestamptz("created_at").notNull().defaultNow(),
}, (t) => [unique().on(t.clusterId, t.weekIso)]);

export const clusterPredictions = pgTable("cluster_predictions", {
  id:              uuid("id").primaryKey().defaultRandom(),
  clusterId:       uuid("cluster_id").notNull().references(() => clusters.id, { onDelete: "cascade" }),
  weekIso:         text("week_iso").notNull(),
  projectedGrowth: numeric("projected_growth", { precision: 6, scale: 2 }),
  confidence:      numeric("confidence", { precision: 4, scale: 3 }),
  narrativeText:   text("narrative_text"),
  model:           text("model"),
  createdAt:       timestamptz("created_at").notNull().defaultNow(),
}, (t) => [unique().on(t.clusterId, t.weekIso)]);

export const contradictions = pgTable("contradictions", {
  id:                  uuid("id").primaryKey().defaultRandom(),
  signalId:            uuid("signal_id").notNull().references(() => signals.id, { onDelete: "cascade" }),
  contradictsSignalId: uuid("contradicts_signal_id").notNull().references(() => signals.id, { onDelete: "cascade" }),
  claimText:           text("claim_text").notNull(),
  probability:         numeric("probability", { precision: 4, scale: 3 }).notNull(),
  createdAt:           timestamptz("created_at").notNull().defaultNow(),
}, (t) => [unique().on(t.signalId, t.contradictsSignalId)]);

export const narratives = pgTable("narratives", {
  id:               uuid("id").primaryKey().defaultRandom(),
  theme:            text("theme").notNull(),
  startWeek:        text("start_week").notNull(),
  endWeek:          text("end_week"),
  shiftDescription: text("shift_description"),
  signalCount:      integer("signal_count").notNull().default(0),
  createdAt:        timestamptz("created_at").notNull().defaultNow(),
});

export const opportunities = pgTable("opportunities", {
  id:                 uuid("id").primaryKey().defaultRandom(),
  title:              text("title").notNull(),
  technology:         text("technology"),
  marketSizeEstimate: text("market_size_estimate"),
  keyRisks:           jsonb("key_risks").notNull().default([]),
  comparableCompanies: jsonb("comparable_companies").notNull().default([]),
  sourceSignalIds:    jsonb("source_signal_ids").notNull().default([]),
  weekIso:            text("week_iso"),
  score:              integer("score"),
  status:             text("status").notNull().default("draft"),
  createdAt:          timestamptz("created_at").notNull().defaultNow(),
});

export const systemConfig = pgTable("system_config", {
  key:       text("key").primaryKey(),
  value:     text("value").notNull(),
  updatedAt: timestamptz("updated_at").notNull().defaultNow(),
});

export const entityNodes = pgTable("entity_nodes", {
  id:             uuid("id").primaryKey().defaultRandom(),
  name:           text("name").notNull().unique(),
  normalizedKey:   text("normalized_key").notNull().unique(),
  kind:           text("kind").notNull(),
  meta:           jsonb("meta").notNull().default({}),
  createdAt:      timestamptz("created_at").notNull().defaultNow(),
});

export const entityAliases = pgTable("entity_aliases", {
  id:                uuid("id").primaryKey().defaultRandom(),
  entityId:          uuid("entity_id").notNull().references(() => entityNodes.id, { onDelete: "cascade" }),
  aliasNormalized:    text("alias_normalized").notNull().unique(),
  createdAt:         timestamptz("created_at").notNull().defaultNow(),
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
  weekIso:    text("week_iso").notNull(),
  signalCount: integer("signal_count").notNull().default(0),
  avgScore:   numeric("avg_score", { precision: 5, scale: 2 }),
  updatedAt:  timestamptz("updated_at").notNull().defaultNow(),
}, (t) => [unique().on(t.entityId, t.weekIso)]);

export const entityRollups = pgTable("entity_rollups", {
  id:                     uuid("id").primaryKey().defaultRandom(),
  entityId:               uuid("entity_id").notNull().references(() => entityNodes.id, { onDelete: "cascade" }),
  weekIso:               text("week_iso").notNull(),
  summaryMd:             text("summary_md").notNull(),
  model:                 text("model"),
  signalCountSnapshotted: integer("signal_count_snapshotted"),
  generatedAt:           timestamptz("generated_at").notNull().defaultNow(),
}, (t) => [unique().on(t.entityId, t.weekIso)]);

export const entityEdges = pgTable("entity_edges", {
  id:             uuid("id").primaryKey().defaultRandom(),
  fromId:         uuid("from_id").notNull().references(() => entityNodes.id, { onDelete: "cascade" }),
  toId:           uuid("to_id").notNull().references(() => entityNodes.id, { onDelete: "cascade" }),
  relation:       text("relation").notNull(),
  weight:         real("weight").notNull().default(1.0),
  sourceSignalId: uuid("source_signal_id").references(() => signals.id, { onDelete: "set null" }),
  createdAt:      timestamptz("created_at").notNull().defaultNow(),
}, (t) => [unique().on(t.fromId, t.toId, t.relation)]);

export const weeklySignalSelections = pgTable("weekly_signal_selections", {
  id:             uuid("id").primaryKey().defaultRandom(),
  weekIso:        text("week_iso").notNull(),
  signalId:       uuid("signal_id").notNull().references(() => signals.id, { onDelete: "cascade" }),
  globalRank:     integer("global_rank").notNull(),
  categoryRank:   integer("category_rank").notNull().default(0),
  selectedFor:    text("selected_for").array().notNull().default([]),
  diversityGroup: text("diversity_group"),
  createdAt:      timestamptz("created_at").notNull().defaultNow(),
}, (t) => [unique().on(t.weekIso, t.signalId)]);

// ============ PHASE B PRODUCT TABLES ============

export const userProfiles = pgTable("user_profiles", {
  userId:               text("user_id").primaryKey(),
  persona:              text("persona").notNull().default("founder"),
  plan:                 text("plan").notNull().default("trial"),
  trialEndsAt:          timestamptz("trial_ends_at"),
  onboardingCompleted:  boolean("onboarding_completed").notNull().default(false),
  apiKey:               text("api_key").unique(),
  newsletterFrequency:  text("newsletter_frequency").notNull().default("weekly"),
  createdAt:            timestamptz("created_at").notNull().defaultNow(),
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
  plan:                  text("plan").primaryKey(),
  maxWatchlists:         integer("max_watchlists"),
  signalsPerDay:         integer("signals_per_day"),
  delayedHours:          integer("delayed_hours").notNull().default(0),
  hasOperatorActions:    boolean("has_operator_actions").notNull().default(false),
  hasOpportunityScores:  boolean("has_opportunity_scores").notNull().default(false),
  hasTeamFeatures:       boolean("has_team_features").notNull().default(false),
  hasApiAccess:          boolean("has_api_access").notNull().default(false),
  hasExports:            boolean("has_exports").notNull().default(false),
});

export const referrals = pgTable("referrals", {
  id:         uuid("id").primaryKey().defaultRandom(),
  referrerId: text("referrer_id").notNull(),
  referredId: text("referred_id").notNull().unique(),
  creditedAt: timestamptz("credited_at"),
  createdAt:  timestamptz("created_at").notNull().defaultNow(),
});

export const ingestRuns = pgTable("ingest_runs", {
  id:          uuid("id").primaryKey().defaultRandom(),
  sourceId:    uuid("source_id").references(() => sources.id, { onDelete: "set null" }),
  startedAt:   timestamptz("started_at").notNull().defaultNow(),
  endedAt:     timestamptz("ended_at"),
  itemsSeen:   integer("items_seen").notNull().default(0),
  itemsNew:    integer("items_new").notNull().default(0),
  itemsFailed: integer("items_failed").notNull().default(0),
  error:       text("error"),
});
