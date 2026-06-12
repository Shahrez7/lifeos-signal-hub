import { db } from "@/lib/db/client";
import { userProfiles, planEntitlements, watchlists, signalViews, apiRequestLog } from "@/lib/db/schema";
import { eq, and, gte, count } from "drizzle-orm";
import { trialEndsAtFromNow } from "@/lib/trial";

export type { PlanKey } from "@/lib/plans";
export { PLAN_LABELS } from "@/lib/plans";
import type { PlanKey } from "@/lib/plans";
export type EntitlementKey = keyof Omit<typeof planEntitlements.$inferSelect, "plan">;
export type PlanEntitlements = typeof planEntitlements.$inferSelect;

const API_DAILY_LIMITS: Partial<Record<PlanKey, number>> = {
  pro:        2_000,
  team:       10_000,
  enterprise: 50_000,
};

function utcDateString(d = new Date()) {
  return d.toISOString().slice(0, 10);
}

function startOfUtcDay(d = new Date()) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export async function getUserPlan(userId: string): Promise<PlanKey> {
  const profile = await db.query.userProfiles.findFirst({
    where: eq(userProfiles.userId, userId),
  });
  if (!profile) return "trial";

  if (profile.plan === "trial") {
    const now = new Date();
    if (!profile.trialEndsAt) {
      await db
        .update(userProfiles)
        .set({ trialEndsAt: trialEndsAtFromNow() })
        .where(eq(userProfiles.userId, userId));
      return "trial";
    }
    if (profile.trialEndsAt < now) {
      await db
        .update(userProfiles)
        .set({ plan: "starter" })
        .where(eq(userProfiles.userId, userId));
      return "starter";
    }
    return "trial";
  }

  return profile.plan as PlanKey;
}

export async function getPlanEntitlements(userId: string): Promise<PlanEntitlements | null> {
  const plan = await getUserPlan(userId);
  const ent = await db.query.planEntitlements.findFirst({
    where: eq(planEntitlements.plan, plan),
  });
  return ent ?? null;
}

export async function checkEntitlement(userId: string, feature: EntitlementKey): Promise<boolean> {
  const ent = await getPlanEntitlements(userId);
  return Boolean(ent?.[feature]);
}

export async function getOrCreateProfile(userId: string) {
  const existing = await db.query.userProfiles.findFirst({
    where: eq(userProfiles.userId, userId),
  });
  if (existing) return existing;

  const trialEndsAt = trialEndsAtFromNow();
  await db
    .insert(userProfiles)
    .values({ userId, plan: "trial", trialEndsAt })
    .onConflictDoNothing();

  const profile = await db.query.userProfiles.findFirst({
    where: eq(userProfiles.userId, userId),
  });
  if (!profile) throw new Error("Failed to create user profile");
  return profile;
}

export async function getDailySignalViewCount(userId: string): Promise<number> {
  const today = utcDateString();
  const [row] = await db
    .select({ total: count() })
    .from(signalViews)
    .where(and(eq(signalViews.userId, userId), eq(signalViews.viewDate, today)));
  return Number(row?.total ?? 0);
}

async function hasViewedSignalToday(userId: string, signalId: string): Promise<boolean> {
  const today = utcDateString();
  const [row] = await db
    .select({ signalId: signalViews.signalId })
    .from(signalViews)
    .where(
      and(
        eq(signalViews.userId, userId),
        eq(signalViews.signalId, signalId),
        eq(signalViews.viewDate, today),
      ),
    )
    .limit(1);
  return Boolean(row);
}

async function recordSignalView(userId: string, signalId: string) {
  const today = utcDateString();
  await db
    .insert(signalViews)
    .values({ userId, signalId, viewDate: today })
    .onConflictDoNothing({ target: [signalViews.userId, signalViews.signalId, signalViews.viewDate] });
}

export type SignalViewAccess =
  | { allowed: true; viewsToday: number; limit: number | null }
  | { allowed: false; viewsToday: number; limit: number; reason: "daily_limit" };

/** Check daily cap and record a new unique signal view when allowed. */
export async function accessSignalView(userId: string, signalId: string): Promise<SignalViewAccess> {
  const ent = await getPlanEntitlements(userId);
  const limit = ent?.signalsPerDay ?? null;

  if (limit === null) {
    if (!(await hasViewedSignalToday(userId, signalId))) {
      await recordSignalView(userId, signalId);
    }
    const viewsToday = await getDailySignalViewCount(userId);
    return { allowed: true, viewsToday, limit: null };
  }

  const alreadyViewed = await hasViewedSignalToday(userId, signalId);
  const viewsToday = await getDailySignalViewCount(userId);

  if (alreadyViewed) {
    return { allowed: true, viewsToday, limit };
  }

  if (viewsToday >= limit) {
    return { allowed: false, viewsToday, limit, reason: "daily_limit" };
  }

  await recordSignalView(userId, signalId);
  return { allowed: true, viewsToday: viewsToday + 1, limit };
}

export async function getWatchlistQuota(userId: string) {
  const ent = await getPlanEntitlements(userId);
  const max = ent?.maxWatchlists ?? null;
  const [row] = await db
    .select({ total: count() })
    .from(watchlists)
    .where(eq(watchlists.userId, userId));
  const current = Number(row?.total ?? 0);
  return {
    current,
    max,
    allowed: max === null || current < max,
  };
}

export async function assertCanCreateWatchlist(userId: string) {
  const quota = await getWatchlistQuota(userId);
  if (!quota.allowed) {
    throw new Response(
      JSON.stringify({
        error: "Watchlist limit reached",
        current: quota.current,
        max: quota.max,
      }),
      { status: 403, headers: { "Content-Type": "application/json" } },
    );
  }
  return quota;
}

export async function checkApiRateLimit(userId: string, endpoint: string, plan: PlanKey) {
  const dailyLimit = API_DAILY_LIMITS[plan];
  if (dailyLimit === undefined) {
    return { allowed: false, remaining: 0, limit: 0 };
  }

  const since = startOfUtcDay();
  const [row] = await db
    .select({ total: count() })
    .from(apiRequestLog)
    .where(and(eq(apiRequestLog.userId, userId), gte(apiRequestLog.requestedAt, since)));

  const used = Number(row?.total ?? 0);
  if (used >= dailyLimit) {
    return { allowed: false, remaining: 0, limit: dailyLimit };
  }

  await db.insert(apiRequestLog).values({ userId, endpoint });
  return { allowed: true, remaining: dailyLimit - used - 1, limit: dailyLimit };
}

