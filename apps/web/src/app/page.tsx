import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { SignalCard } from "@/components/SignalCard";
import { getPublicSampleSignals, getAnalysesBySignalIds } from "@/lib/signals";
import { attachIntelligence } from "@/lib/signal-intelligence";
import { withTimeout } from "@/lib/with-timeout";
import { LinkButton } from "@/components/ui/link-button";
import { Card, CardContent } from "@/components/ui/card";
import { MetricCard } from "@/components/ui/metric-card";
import { HeroVisual } from "@/components/marketing/HeroVisual";
import { TrustLogos } from "@/components/marketing/TrustLogos";
import { SiteFooter } from "@/components/marketing/SiteFooter";
import { Radio, TrendingUp, Shield, Globe, Terminal, Zap, Sparkles } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const rawSignals = await withTimeout(getPublicSampleSignals(5).catch(() => []), 8_000, []);
  const analysisMap = await withTimeout(
    getAnalysesBySignalIds(rawSignals.map((s) => s.id)).catch(() => new Map()),
    5_000,
    new Map(),
  );
  const signals = attachIntelligence(rawSignals, analysisMap);

  return (
    <div className="min-h-dvh bg-[var(--color-background)] overflow-x-hidden">
      <Navbar />

      {/* Hero — split layout */}
      <section className="relative overflow-visible bg-white border-b border-[var(--color-border)]">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_-20%,rgba(37,99,235,0.08),transparent)] pointer-events-none" />
        <div className="relative mx-auto max-w-7xl w-full px-4 sm:px-6 py-12 sm:py-16 md:py-24 lg:py-28">
          <div className="grid lg:grid-cols-2 gap-10 lg:gap-12 xl:gap-16 items-center min-w-0">
            <div className="min-w-0 max-w-full animate-fade-in">
              <p className="inline-flex max-w-full flex-wrap items-center gap-2 text-sm font-semibold text-[var(--color-accent)] mb-5 sm:mb-6 px-3 py-1.5 rounded-full bg-[var(--color-accent-muted)] border border-[var(--color-accent)]/20">
                <span className="size-2 shrink-0 rounded-full bg-[var(--color-success)] pulse-live" />
                <span className="min-w-0">AI market intelligence platform</span>
              </p>
              <h1 className="text-[clamp(1.875rem,5.5vw,4rem)] font-bold tracking-tight text-[var(--color-foreground)] leading-[1.1] text-balance break-words">
                Know what matters{" "}
                <span className="text-gradient block sm:inline">before the market does.</span>
              </h1>
              <p className="mt-5 sm:mt-6 text-base sm:text-lg text-[var(--color-muted-foreground)] leading-relaxed max-w-[560px]">
                Real-time signal intelligence from 40+ sources. Operator-grade synthesis for founders, agencies, and investors who need to act — not scroll.
              </p>
              <div className="mt-8 sm:mt-10 flex flex-col sm:flex-row flex-wrap gap-3 sm:gap-4">
                <LinkButton href="/sign-up" size="lg" className="w-full sm:w-auto justify-center">
                  Start Free Trial
                </LinkButton>
                <LinkButton href="/feed" variant="secondary" size="lg" className="w-full sm:w-auto justify-center">
                  Watch Live Feed
                </LinkButton>
              </div>
              <p className="mt-4 sm:mt-5 text-[13px] text-[var(--color-muted-foreground)]">
                3-day free trial · Upgrade for Pro features
              </p>
            </div>
            <div className="min-w-0 w-full max-w-full">
              <HeroVisual />
            </div>
          </div>
        </div>
      </section>

      <TrustLogos />

      {/* Stats */}
      <section className="section-muted">
        <div className="mx-auto max-w-7xl px-6 py-14">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <MetricCard label="Signals tracked" value="12,800+" accent="blue" />
            <MetricCard label="Sources" value="43" accent="green" />
            <MetricCard label="Weeks of history" value="18+" accent="purple" />
            <MetricCard label="Updated" value="Hourly" accent="blue" />
          </div>
        </div>
      </section>

      {/* Live signals */}
      <section className="bg-white">
        <div className="mx-auto max-w-7xl px-6 py-20">
          <div className="mb-10 flex flex-col md:flex-row md:items-end md:justify-between gap-4">
            <div>
              <h2 className="text-[clamp(1.5rem,4vw,2.25rem)] font-bold tracking-tight text-[var(--color-foreground)] text-balance">
                What&apos;s moving now
              </h2>
              <p className="mt-2 text-[15px] text-[var(--color-muted-foreground)] max-w-lg">
                Live intelligence terminal — operator actions unlock with Pro.
              </p>
            </div>
            <Link href="/feed" className="text-sm font-semibold text-[var(--color-accent)] hover:underline shrink-0">
              View full feed →
            </Link>
          </div>
          <div className="grid gap-4 max-w-4xl">
            {signals.length > 0 ? (
              signals.map((s) => (
                <SignalCard
                  key={s.id}
                  signal={s}
                  gated
                  whyItMatters={s.whyItMatters}
                  operatorAction={s.operatorAction}
                  linkable={false}
                />
              ))
            ) : (
              <Card>
                <CardContent className="py-12 text-center text-[15px] text-[var(--color-muted-foreground)]">
                  Connect your database and run ingestion to populate sample signals.
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </section>

      {/* Built for operators */}
      <section className="section-alt border-y border-[var(--color-border)]">
        <div className="mx-auto max-w-7xl px-6 py-20 grid lg:grid-cols-2 gap-16 items-center">
          <div>
            <h2 className="text-[clamp(1.5rem,4vw,2.25rem)] font-bold tracking-tight text-[var(--color-foreground)] mb-4 text-balance">
              Built for operators, not spectators
            </h2>
            <p className="text-[15px] text-[var(--color-muted-foreground)] leading-relaxed mb-4">
              We ingest hundreds of signals daily from GitHub, arXiv, Hacker News, and enterprise feeds — then apply multi-agent analysis to extract what actually matters.
            </p>
            <p className="text-[15px] text-[var(--color-muted-foreground)] leading-relaxed">
              The output isn&apos;t a summary. It&apos;s a decision brief: what changed, why it matters for your role, and what to do next.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {[
              { icon: Radio, label: "Multi-source ingestion", desc: "GitHub, arXiv, HN, enterprise feeds" },
              { icon: Terminal, label: "Multi-agent synthesis", desc: "Debate, critique, adversarial scoring" },
              { icon: TrendingUp, label: "Trend prediction", desc: "Cluster momentum with forecasting" },
              { icon: Shield, label: "Operator framing", desc: "Founder, agency, investor personas" },
            ].map(({ icon: Icon, label, desc }) => (
              <Card key={label} className="p-0">
                <CardContent className="py-5">
                  <div className="flex size-11 items-center justify-center rounded-[var(--radius-lg)] gradient-icon mb-4 group-hover:scale-105 transition">
                    <Icon className="size-5 text-white" />
                  </div>
                  <h3 className="text-base font-semibold text-[var(--color-foreground)] mb-1">{label}</h3>
                  <p className="text-[13px] text-[var(--color-muted-foreground)]">{desc}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Feature grid */}
      <section className="bg-[var(--color-background)]">
        <div className="mx-auto max-w-7xl px-6 py-20">
          <div className="mb-14 text-center max-w-2xl mx-auto">
            <h2 className="text-[clamp(1.5rem,4vw,2.25rem)] font-bold tracking-tight text-[var(--color-foreground)] text-balance">
              Everything you need to stay ahead
            </h2>
            <p className="mt-3 text-[15px] text-[var(--color-muted-foreground)]">
              Enterprise-grade intelligence workflows in one operational platform.
            </p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {[
              { icon: Radio, title: "Real-time feed", desc: "40+ curated sources, updated hourly." },
              { icon: TrendingUp, title: "Trend tracking", desc: "Rising, stable, and fading clusters with velocity." },
              { icon: Globe, title: "Semantic search", desc: "Find related signals across weeks of history." },
              { icon: Sparkles, title: "Operator actions", desc: "Persona-aware next steps for your role." },
              { icon: Terminal, title: "Research archive", desc: "Newsletters and reports indexed and searchable." },
              { icon: Zap, title: "Watchlists", desc: "Track signals, companies, and themes." },
            ].map(({ icon: Icon, title, desc }) => (
              <Card key={title}>
                <CardContent className="py-6">
                  <div className="flex size-12 items-center justify-center rounded-[var(--radius-lg)] gradient-icon mb-5">
                    <Icon className="size-6 text-white" />
                  </div>
                  <h3 className="text-lg font-semibold text-[var(--color-foreground)] mb-2">{title}</h3>
                  <p className="text-[15px] text-[var(--color-muted-foreground)] leading-relaxed">{desc}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing teaser */}
      <section className="bg-white border-t border-[var(--color-border)]">
        <div className="mx-auto max-w-7xl px-6 py-20 text-center">
          <h2 className="text-[clamp(1.5rem,4vw,2.25rem)] font-bold tracking-tight text-[var(--color-foreground)] mb-4 text-balance">
            Operator-grade pricing
          </h2>
          <p className="text-[15px] text-[var(--color-muted-foreground)] mb-12">3-day free trial. Upgrade anytime for Pro.</p>
          <div className="grid md:grid-cols-3 gap-6 max-w-4xl mx-auto mb-12 text-left">
            {[
              { plan: "Starter", price: "$29/mo", features: ["50 signals/day", "24hr delay", "1 watchlist"] },
              {
                plan: "Pro",
                price: "$149/mo",
                features: ["Real-time", "Operator actions", "API", "Unlimited watchlists"],
                highlighted: true,
              },
              { plan: "Team", price: "$499/mo", features: ["Everything in Pro", "10 seats", "Shared watchlists"] },
            ].map(({ plan, price, features, highlighted }) => (
              <Card
                key={plan}
                className={
                  highlighted
                    ? "bg-[var(--color-primary)] text-white border-transparent shadow-[var(--shadow-glow-pro)] md:scale-[1.02]"
                    : ""
                }
              >
                <CardContent className="py-6">
                  {highlighted && (
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-accent)] mb-2 bg-white/10 inline-block px-2 py-0.5 rounded">
                      Most Popular
                    </p>
                  )}
                  <div
                    className={`text-xs font-semibold uppercase tracking-wide ${highlighted ? "text-white/70" : "text-[var(--color-muted-foreground)]"}`}
                  >
                    {plan}
                  </div>
                  <div className={`text-3xl font-bold mt-1 mb-4 ${highlighted ? "text-white" : ""}`}>{price}</div>
                  <ul className={`space-y-2 text-[15px] ${highlighted ? "text-white/80" : "text-[var(--color-muted-foreground)]"}`}>
                    {features.map((f) => (
                      <li key={f} className="flex gap-2">
                        <span className={highlighted ? "text-[var(--color-success)]" : "text-[var(--color-accent)]"}>✓</span>
                        {f}
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            ))}
          </div>
          <LinkButton href="/sign-up" size="lg">
            Start Operating
          </LinkButton>
          <p className="mt-4">
            <Link href="/pricing" className="text-sm font-medium text-[var(--color-accent)] hover:underline">
              Compare all plans →
            </Link>
          </p>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
