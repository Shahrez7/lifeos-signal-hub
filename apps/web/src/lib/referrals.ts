import { db } from "@/lib/db/client";
import { referrals, user } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import type { PlanKey } from "@/lib/entitlements";
import { track } from "@/lib/posthog";

export const REFERRER_COOKIE = "lifeos_referrer_id";

const PAID_PLANS = new Set<PlanKey>(["starter", "pro", "team", "enterprise"]);

export async function recordReferral(referrerId: string, referredId: string): Promise<boolean> {
  if (referrerId === referredId) return false;

  const [referrer] = await db.select({ id: user.id }).from(user).where(eq(user.id, referrerId)).limit(1);
  if (!referrer) return false;

  try {
    await db.insert(referrals).values({ referrerId, referredId }).onConflictDoNothing();
    return true;
  } catch {
    return false;
  }
}

export async function creditReferralOnPaidPlan(referredUserId: string, plan: PlanKey) {
  if (!PAID_PLANS.has(plan) || plan === "trial") return;

  const [row] = await db
    .select({
      id: referrals.id,
      referrerId: referrals.referrerId,
      creditedAt: referrals.creditedAt,
    })
    .from(referrals)
    .where(eq(referrals.referredId, referredUserId))
    .limit(1);

  if (!row || row.creditedAt) return;

  await db
    .update(referrals)
    .set({ creditedAt: new Date() })
    .where(eq(referrals.id, row.id));

  track(referredUserId, "referral.converted", { referrerId: row.referrerId, plan });
  track(row.referrerId, "referral.credited", { referredId: referredUserId, plan });
}
