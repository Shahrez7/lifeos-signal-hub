import crypto from "node:crypto";
import { db } from "@/lib/db/client";
import { userProfiles } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import type { PlanKey } from "@/lib/entitlements";
import { creditReferralOnPaidPlan } from "@/lib/referrals";
import { track } from "@/lib/posthog";

export type CheckoutPlan = "starter" | "pro" | "team";

const ACTIVE_SUBSCRIPTION_STATUSES = new Set([
  "active",
  "on_trial",
  "paused",
]);

type LemonWebhookPayload = {
  meta: {
    event_name: string;
    custom_data?: Record<string, string>;
  };
  data: {
    id: string;
    attributes: {
      customer_id: number;
      variant_id: number;
      status: string;
      ends_at: string | null;
      urls?: {
        customer_portal?: string | null;
        update_payment_method?: string | null;
      };
    };
  };
};

function envVariant(plan: CheckoutPlan): string | undefined {
  const key = `LEMONSQUEEZY_VARIANT_${plan.toUpperCase()}` as const;
  return process.env[key]?.trim() || undefined;
}

export function planFromVariantId(variantId: string | number): PlanKey | null {
  const id = String(variantId);
  for (const plan of ["starter", "pro", "team"] as const) {
    if (envVariant(plan) === id) return plan;
  }
  return null;
}

export function isLemonSqueezyConfigured(): boolean {
  return Boolean(
    process.env.LEMONSQUEEZY_STORE_SLUG?.trim()
    && process.env.LEMONSQUEEZY_WEBHOOK_SECRET?.trim(),
  );
}

export function buildCheckoutUrl(
  plan: CheckoutPlan,
  userId: string,
  email?: string | null,
): string | null {
  const store = process.env.LEMONSQUEEZY_STORE_SLUG?.trim();
  const variantId = envVariant(plan);
  if (!store || !variantId) return null;

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3001";
  const params = new URLSearchParams();
  params.set("checkout[custom][user_id]", userId);
  params.set("checkout[custom][plan]", plan);
  if (email) params.set("checkout[email]", email);
  params.set("checkout[redirect]", `${appUrl}/app/settings/billing?checkout=success`);

  return `https://${store}.lemonsqueezy.com/checkout/buy/${variantId}?${params.toString()}`;
}

export function verifyLemonSqueezySignature(
  rawBody: string,
  signatureHeader: string | null,
): boolean {
  const secret = process.env.LEMONSQUEEZY_WEBHOOK_SECRET;
  if (!secret || !signatureHeader) return false;

  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  try {
    const a = Buffer.from(expected, "hex");
    const b = Buffer.from(signatureHeader, "hex");
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function subscriptionStillGrantsAccess(status: string, endsAt: string | null): boolean {
  if (ACTIVE_SUBSCRIPTION_STATUSES.has(status)) return true;
  if (endsAt && new Date(endsAt) > new Date()) return true;
  return false;
}

function resolvePlanFromWebhook(
  variantId: number,
  status: string,
  endsAt: string | null,
  customPlan?: string,
): PlanKey {
  const fromVariant = planFromVariantId(variantId);
  const fromCustom = customPlan && ["starter", "pro", "team", "enterprise"].includes(customPlan)
    ? (customPlan as PlanKey)
    : null;
  const mapped = fromVariant ?? fromCustom;
  if (!mapped) return "starter";
  if (subscriptionStillGrantsAccess(status, endsAt)) return mapped;
  return "starter";
}

export async function processLemonSqueezyWebhook(payload: LemonWebhookPayload): Promise<void> {
  const eventName = payload.meta.event_name;
  if (!eventName.startsWith("subscription_")) return;

  const attrs = payload.data.attributes;
  const userId = payload.meta.custom_data?.user_id;
  if (!userId) {
    console.warn("[lemonsqueezy] webhook missing meta.custom_data.user_id");
    return;
  }

  const plan = resolvePlanFromWebhook(
    attrs.variant_id,
    attrs.status,
    attrs.ends_at,
    payload.meta.custom_data?.plan,
  );
  const portalUrl = attrs.urls?.customer_portal ?? null;

  const [previous] = await db
    .select({ plan: userProfiles.plan })
    .from(userProfiles)
    .where(eq(userProfiles.userId, userId))
    .limit(1);

  await db
    .update(userProfiles)
    .set({
      plan,
      lemonCustomerId: String(attrs.customer_id),
      lemonSubscriptionId: payload.data.id,
      lemonSubscriptionStatus: attrs.status,
      lemonPortalUrl: portalUrl,
    })
    .where(eq(userProfiles.userId, userId));

  if (subscriptionStillGrantsAccess(attrs.status, attrs.ends_at) && plan !== "trial" && previous?.plan !== plan) {
    track(userId, "plan.upgraded", { plan, event: eventName });
  }

  if (subscriptionStillGrantsAccess(attrs.status, attrs.ends_at)) {
    await creditReferralOnPaidPlan(userId, plan);
  }
}

export function webhookHasMeta(body: unknown): body is LemonWebhookPayload {
  if (!body || typeof body !== "object") return false;
  const meta = (body as LemonWebhookPayload).meta;
  return Boolean(meta && typeof meta.event_name === "string");
}
