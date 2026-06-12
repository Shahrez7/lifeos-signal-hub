import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { referrals } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { getOrCreateProfile, getUserPlan, PLAN_LABELS } from "@/lib/entitlements";
import { CreditCard, Gift } from "lucide-react";
import { ReferralCopy } from "./ReferralCopy";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/link-button";
import { StatusBadge } from "@/components/ui/status-badge";

export const metadata: Metadata = { title: "Billing & Plan" };
export const dynamic = "force-dynamic";

const PLAN_PRICES: Record<string, string> = {
  trial: "Free (3-day trial)",
  starter: "$29 / month",
  pro: "$149 / month",
  team: "$499 / month",
  enterprise: "Custom",
};

export default async function BillingSettingsPage() {
  const session = await requireSession();
  const userId = session.user.id;
  const [profile, plan] = await Promise.all([getOrCreateProfile(userId), getUserPlan(userId)]);

  const referralCount = await db
    .select()
    .from(referrals)
    .where(eq(referrals.referrerId, userId))
    .then((r) => r.length);

  const trialDaysLeft =
    profile.trialEndsAt && plan === "trial"
      ? Math.max(0, Math.ceil((profile.trialEndsAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
      : null;

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? process.env.BETTER_AUTH_URL ?? "";
  const referralUrl = `${appUrl}/sign-up?ref=${userId}`;

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle>Current plan</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="flex items-start justify-between flex-wrap gap-4">
            <div>
              <p className="text-2xl font-semibold text-[var(--color-foreground)]">
                {PLAN_LABELS[plan as keyof typeof PLAN_LABELS] ?? plan}
              </p>
              <p className="text-sm text-[var(--color-muted-foreground)] mt-1">{PLAN_PRICES[plan] ?? ""}</p>
              {trialDaysLeft !== null && (
                <StatusBadge variant={trialDaysLeft <= 2 ? "warning" : "info"} className="mt-3">
                  {trialDaysLeft === 0
                    ? "Trial ends today"
                    : `${trialDaysLeft} day${trialDaysLeft !== 1 ? "s" : ""} left in trial`}
                </StatusBadge>
              )}
            </div>
            <div className="flex flex-col gap-2">
              {(plan === "trial" || plan === "starter") && (
                <LinkButton href="/api/billing/checkout?plan=pro" variant="primary" className="h-9 px-4 text-xs w-full">
                  <CreditCard className="size-3.5" />
                  Upgrade to Pro
                </LinkButton>
              )}
              {profile.lemonPortalUrl ? (
                <a
                  href={profile.lemonPortalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 h-9 px-4 text-xs font-medium rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-foreground)] hover:bg-[var(--color-muted)] transition w-full"
                >
                  <CreditCard className="size-3.5" />
                  Manage subscription
                </a>
              ) : (
                <span className="text-xs text-[var(--color-muted-foreground)] px-4 py-2">
                  Manage subscription (after checkout)
                </span>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Plan features</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="grid grid-cols-2 gap-4 text-sm">
            {[
              ["Signals", plan === "starter" ? "50/day, 24hr delay" : "Unlimited, real-time"],
              ["Operator actions", plan === "starter" ? "Not included" : "Included"],
              ["Watchlists", plan === "starter" ? "1 max" : "Unlimited"],
              ["API access", ["pro", "team", "enterprise"].includes(plan) ? "Included" : "Not included"],
            ].map(([label, value]) => (
              <div key={label}>
                <p className="text-xs text-[var(--color-muted-foreground)]">{label}</p>
                <p className="font-medium text-[var(--color-foreground)] mt-0.5">{value}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Gift className="size-4 text-[var(--color-accent)]" />
            <CardTitle>Referral program</CardTitle>
          </div>
          <p className="text-sm text-[var(--color-muted-foreground)]">
            Share your link. When someone signs up and becomes a paying member, you both get 1 month free.
          </p>
        </CardHeader>
        <CardContent className="pt-0 space-y-3">
          <ReferralCopy referralUrl={referralUrl} />
          <p className="text-xs text-[var(--color-muted-foreground)]">
            {referralCount} referral{referralCount !== 1 ? "s" : ""} so far
          </p>
        </CardContent>
      </Card>

      <p className="text-xs text-[var(--color-muted-foreground)] leading-relaxed">
        Subscriptions are billed through Lemon Squeezy. Cancellations and refunds are described in our{" "}
        <Link href="/legal/refunds" className="text-[var(--color-accent)] hover:underline">
          Refund Policy
        </Link>
        .
      </p>
    </div>
  );
}
