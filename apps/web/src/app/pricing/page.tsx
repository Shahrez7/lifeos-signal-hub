import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { PricingCta } from "@/components/PricingCta";
import type { CheckoutPlan } from "@/lib/lemonsqueezy";
import { getServerSession } from "@/lib/auth/session";
import { Check, Minus, Sparkles } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/link-button";
import { cn } from "@/lib/cn";
import { SiteFooter } from "@/components/marketing/SiteFooter";

export const metadata: Metadata = { title: "Pricing" };

type FeatureRow = {
  feature: string;
  starter: boolean | string;
  pro: boolean | string;
  team: boolean | string;
  enterprise: boolean | string;
};

const FEATURES: FeatureRow[] = [
  { feature: "Signals per day", starter: "50 (24hr delay)", pro: "Unlimited, real-time", team: "Unlimited, real-time", enterprise: "Custom" },
  { feature: "Watchlists", starter: "1", pro: "Unlimited", team: "Unlimited + shared", enterprise: "Custom" },
  { feature: "Operator actions", starter: false, pro: true, team: true, enterprise: true },
  { feature: "Opportunity scores", starter: false, pro: true, team: true, enterprise: true },
  { feature: "API access", starter: false, pro: true, team: true, enterprise: true },
  { feature: "Team workspace", starter: false, pro: false, team: "Up to 10 seats", enterprise: "Custom" },
];

const PLANS = [
  { key: "starter" as const, label: "Starter", price: "$29", per: "/mo", cta: "Get started", highlighted: false },
  { key: "pro" as const, label: "Pro", price: "$149", per: "/mo", cta: "Start free trial", highlighted: true, badge: "Most Popular" },
  { key: "team" as const, label: "Team", price: "$499", per: "/mo", cta: "Start free trial", highlighted: false },
  {
    key: "enterprise" as const,
    label: "Enterprise",
    price: "Custom",
    per: "",
    cta: "Talk to us",
    href: "mailto:hello@lifeos.ai",
    highlighted: false,
  },
];

function Cell({ val }: { val: boolean | string }) {
  if (val === true) return <Check className="size-4 text-[var(--color-success)] mx-auto" />;
  if (val === false) return <Minus className="size-4 text-[var(--color-border)] mx-auto" />;
  return <span className="text-xs text-[var(--color-foreground)]">{val}</span>;
}

export default async function PricingPage() {
  const session = await getServerSession();
  const signedIn = Boolean(session?.user);

  return (
    <div className="min-h-dvh bg-[var(--color-background)]">
      <Navbar />

      <div className="bg-white border-b border-[var(--color-border)]">
        <div className="mx-auto max-w-7xl px-6 py-20 text-center">
          <p className="text-sm font-semibold text-[var(--color-accent)] mb-4">Pricing</p>
          <h1 className="text-[40px] md:text-[48px] font-bold tracking-tight text-[var(--color-foreground)] mb-4 leading-tight">
            Invest in operational intelligence
          </h1>
          <p className="text-lg text-[var(--color-muted-foreground)] max-w-2xl mx-auto">
            3-day free trial to explore the product. Pro unlocks operator actions and real-time feed.
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-6 py-16">
        <div className="grid md:grid-cols-4 gap-5 mb-20 items-stretch">
          {PLANS.map((p) => (
            <Card
              key={p.key}
              hover={!p.highlighted}
              className={cn(
                "flex flex-col relative",
                p.highlighted &&
                  "bg-[var(--color-primary)] text-white border-transparent shadow-[var(--shadow-glow-pro)] md:scale-105 z-10",
              )}
            >
              <CardContent className="py-8 flex flex-col flex-1">
                {p.highlighted && "badge" in p && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 text-[10px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-[var(--color-accent)] text-white shadow-lg">
                    {p.badge}
                  </span>
                )}
                <p
                  className={cn(
                    "text-xs font-bold uppercase tracking-wider",
                    p.highlighted ? "text-white/60" : "text-[var(--color-muted-foreground)]",
                  )}
                >
                  {p.label}
                </p>
                <div className="flex items-end gap-1 mt-2 mb-1">
                  <span className={cn("text-4xl font-bold", p.highlighted ? "text-white" : "text-[var(--color-foreground)]")}>
                    {p.price}
                  </span>
                  {p.per && (
                    <span className={cn("text-sm mb-1", p.highlighted ? "text-white/60" : "text-[var(--color-muted-foreground)]")}>
                      {p.per}
                    </span>
                  )}
                </div>
                {p.key === "pro" && (
                  <p className={cn("text-xs mb-6", p.highlighted ? "text-white/70" : "text-[var(--color-muted-foreground)]")}>
                    3-day trial, then $149/mo on Pro
                  </p>
                )}
                {p.key !== "pro" && <div className="mb-6" />}
                <div className="flex-1" />
                {"href" in p && p.href ? (
                  <Link
                    href={p.href}
                    className={cn(
                      "mt-6 block text-center text-sm font-semibold py-3 rounded-[var(--radius-btn)] border transition",
                      p.highlighted
                        ? "border-white/30 hover:bg-white/10"
                        : "border-[var(--color-border)] hover:bg-[var(--color-muted)]",
                    )}
                  >
                    {p.cta}
                  </Link>
                ) : (
                  <PricingCta plan={p.key as CheckoutPlan} highlighted={p.highlighted} cta={p.cta} signedIn={signedIn} />
                )}
              </CardContent>
            </Card>
          ))}
        </div>

        <Card className="overflow-hidden mb-16">
          <div className="px-6 py-5 border-b border-[var(--color-border)] bg-[var(--color-muted)]/50">
            <h2 className="text-lg font-semibold text-[var(--color-foreground)]">Feature comparison</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[15px]">
              <thead>
                <tr className="border-b border-[var(--color-border)]">
                  <th className="text-left p-5 font-semibold text-[var(--color-muted-foreground)]">Feature</th>
                  {PLANS.map((p) => (
                    <th
                      key={p.key}
                      className={cn(
                        "p-5 font-semibold text-center",
                        p.highlighted ? "text-[var(--color-accent)]" : "text-[var(--color-foreground)]",
                      )}
                    >
                      {p.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {FEATURES.map((row) => (
                  <tr key={row.feature} className="hover:bg-[var(--color-muted)]/40 transition">
                    <td className="p-5 font-medium text-[var(--color-foreground)]">{row.feature}</td>
                    <td className="p-5 text-center">
                      <Cell val={row.starter} />
                    </td>
                    <td className="p-5 text-center bg-[var(--color-accent-muted)]/30">
                      <Cell val={row.pro} />
                    </td>
                    <td className="p-5 text-center">
                      <Cell val={row.team} />
                    </td>
                    <td className="p-5 text-center">
                      <Cell val={row.enterprise} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="max-w-2xl mx-auto space-y-4 mb-16">
          <h2 className="text-2xl font-bold text-center text-[var(--color-foreground)] mb-8">FAQ</h2>
          {[
            {
              q: "What happens after the free trial?",
              a: "You'll be prompted to add a payment method. If you don't, your account moves to Starter plan features.",
            },
            { q: "Can I cancel anytime?", a: "Yes. Cancel before your trial ends and you won't be charged." },
            {
              q: "What are operator actions?",
              a: "Persona-aware recommendations for what you should do with each signal.",
            },
          ].map(({ q, a }) => (
            <Card key={q}>
              <CardContent className="py-5">
                <p className="font-semibold text-[var(--color-foreground)] mb-2">{q}</p>
                <p className="text-[15px] text-[var(--color-muted-foreground)]">{a}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="text-center py-12 rounded-[var(--radius-xl)] bg-[var(--color-primary)] text-white shadow-[var(--shadow-float)]">
          <Sparkles className="size-10 mx-auto mb-4 text-[var(--color-accent)]" />
          <h2 className="text-2xl font-bold mb-3">Ready to operate on intelligence?</h2>
          <p className="text-white/70 mb-8 max-w-md mx-auto">Join operators who see signal before consensus forms.</p>
          <LinkButton href={signedIn ? "/api/billing/checkout?plan=pro" : "/sign-up"} variant="pro" size="lg">
            Start Operating
          </LinkButton>
          <p className="text-xs text-white/50 mt-4">3-day trial · No card required</p>
        </div>
      </div>
      <SiteFooter />
    </div>
  );
}
