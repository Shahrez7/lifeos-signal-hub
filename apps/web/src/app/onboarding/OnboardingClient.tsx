"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { clsx } from "clsx";
import { captureEvent } from "@/lib/analytics.client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Persona = "founder" | "agency" | "investor";
type NewsletterFreq = "daily" | "weekly" | "skip";

const CATEGORIES = ["Infrastructure", "Agents", "OSS", "Enterprise", "LLMs"];

const PERSONAS: { key: Persona; label: string; desc: string }[] = [
  { key: "founder", label: "Founder / Builder", desc: "Building an AI-adjacent product — timing and gap identification" },
  { key: "agency", label: "Agency / Consultant", desc: "Selling AI services — weekly client-facing intelligence" },
  { key: "investor", label: "Investor / Angel", desc: "Evaluating deals — structured signal-to-implication synthesis" },
];

function StepProgress({ step }: { step: number }) {
  return (
    <div className="flex items-center gap-2 mb-8">
      {[1, 2, 3, 4].map((n) => (
        <div key={n} className="flex items-center gap-2">
          <div
            className={clsx(
              "size-8 flex items-center justify-center rounded-full border text-sm font-medium transition",
              n < step
                ? "border-[var(--color-accent)] bg-[var(--color-accent)] text-white"
                : n === step
                  ? "border-[var(--color-accent)] text-[var(--color-accent)] bg-[var(--color-accent-muted)]"
                  : "border-[var(--color-border)] text-[var(--color-muted-foreground)]",
            )}
          >
            {n < step ? <Check className="size-4" /> : n}
          </div>
          {n < 4 && (
            <div className={clsx("h-px w-10", n < step ? "bg-[var(--color-accent)]" : "bg-[var(--color-border)]")} />
          )}
        </div>
      ))}
      <span className="ml-2 text-sm text-[var(--color-muted-foreground)]">Step {step} of 4</span>
    </div>
  );
}

function OptionCard({
  selected,
  onClick,
  title,
  description,
}: {
  selected: boolean;
  onClick: () => void;
  title: string;
  description: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        "w-full text-left p-4 rounded-[var(--radius-md)] border transition duration-150",
        selected
          ? "border-[var(--color-accent)] bg-[var(--color-accent-muted)]"
          : "border-[var(--color-border)] hover:bg-[var(--color-muted)]/50",
      )}
    >
      <div className="text-sm font-semibold text-[var(--color-foreground)] mb-0.5">{title}</div>
      <div className="text-xs text-[var(--color-muted-foreground)]">{description}</div>
    </button>
  );
}

export function OnboardingClient() {
  const router = useRouter();

  const [step, setStep] = useState(1);
  const [persona, setPersona] = useState<Persona | null>(null);
  const [interests, setInterests] = useState<string[]>([]);
  const [watchlistName, setWatchlistName] = useState("");
  const [newsletterFreq, setNewsletterFreq] = useState<NewsletterFreq>("weekly");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  function advanceTo(nextStep: number) {
    captureEvent("onboarding.step_completed", { step, persona, interestsCount: interests.length });
    setStep(nextStep);
  }

  function toggleInterest(cat: string) {
    setInterests((prev) => (prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]));
  }

  async function handleComplete() {
    setSaving(true);
    setErr(null);
    try {
      const res = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ persona, interests, watchlistName, newsletterFreq }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? "Could not complete onboarding");
      }
      router.push("/app/feed");
      router.refresh();
    } catch (ex: unknown) {
      setErr(ex instanceof Error ? ex.message : "Could not complete onboarding");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[var(--color-background)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-xl">
        <StepProgress step={step} />

        <Card>
          <CardContent className="pt-8 pb-8">
            {step === 1 && (
              <div>
                <h2 className="text-xl font-semibold text-[var(--color-foreground)] mb-1">What&apos;s your primary role?</h2>
                <p className="text-sm text-[var(--color-muted-foreground)] mb-6">
                  This shapes how we frame operator actions for you.
                </p>
                <div className="space-y-3">
                  {PERSONAS.map((p) => (
                    <OptionCard
                      key={p.key}
                      selected={persona === p.key}
                      onClick={() => setPersona(p.key)}
                      title={p.label}
                      description={p.desc}
                    />
                  ))}
                </div>
                <Button type="button" disabled={!persona} onClick={() => advanceTo(2)} className="mt-6 w-full">
                  Continue
                </Button>
              </div>
            )}

            {step === 2 && (
              <div>
                <h2 className="text-xl font-semibold text-[var(--color-foreground)] mb-1">Select your signal interests</h2>
                <p className="text-sm text-[var(--color-muted-foreground)] mb-6">
                  We&apos;ll weight your feed toward these categories.
                </p>
                <div className="grid grid-cols-2 gap-2 mb-6">
                  {CATEGORIES.map((cat) => {
                    const active = interests.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => toggleInterest(cat)}
                        className={clsx(
                          "p-3 rounded-[var(--radius-md)] border text-sm transition flex items-center gap-2",
                          active
                            ? "border-[var(--color-accent)] bg-[var(--color-accent-muted)] text-[var(--color-accent)]"
                            : "border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)]",
                        )}
                      >
                        {active && <Check className="size-3.5 shrink-0" />}
                        {cat}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-3">
                  <Button type="button" variant="secondary" onClick={() => setStep(1)}>
                    Back
                  </Button>
                  <Button type="button" onClick={() => advanceTo(3)} className="flex-1">
                    Continue
                  </Button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div>
                <h2 className="text-xl font-semibold text-[var(--color-foreground)] mb-1">Name your first watchlist</h2>
                <p className="text-sm text-[var(--color-muted-foreground)] mb-6">
                  We&apos;ll auto-populate it with top signals matching your interests. You can rename or create more later.
                </p>
                <Input
                  value={watchlistName}
                  onChange={(e) => setWatchlistName(e.target.value)}
                  placeholder="e.g. AI Infrastructure, Competitor Watch"
                />
                <p className="text-xs text-[var(--color-muted-foreground)] mt-2">Leave empty to skip for now</p>
                <div className="flex gap-3 mt-6">
                  <Button type="button" variant="secondary" onClick={() => setStep(2)}>
                    Back
                  </Button>
                  <Button type="button" onClick={() => advanceTo(4)} className="flex-1">
                    Continue
                  </Button>
                </div>
              </div>
            )}

            {step === 4 && (
              <div>
                <h2 className="text-xl font-semibold text-[var(--color-foreground)] mb-1">Newsletter preference</h2>
                <p className="text-sm text-[var(--color-muted-foreground)] mb-6">
                  How often do you want the synthesized intelligence digest?
                </p>
                <div className="space-y-3 mb-6">
                  {[
                    { key: "daily" as const, label: "Daily brief", desc: "Morning digest of top 5 signals with implications" },
                    {
                      key: "weekly" as const,
                      label: "Weekly intelligence",
                      desc: "Full weekly synthesis: trends, operator actions, opportunities",
                    },
                    { key: "skip" as const, label: "Skip for now", desc: "I'll check the feed directly" },
                  ].map((opt) => (
                    <OptionCard
                      key={opt.key}
                      selected={newsletterFreq === opt.key}
                      onClick={() => setNewsletterFreq(opt.key)}
                      title={opt.label}
                      description={opt.desc}
                    />
                  ))}
                </div>
                {err && (
                  <p className="text-sm text-[var(--color-destructive)] rounded-md bg-red-50 px-3 py-2 mb-4">
                    {err}
                  </p>
                )}
                <div className="flex gap-3">
                  <Button type="button" variant="secondary" onClick={() => setStep(3)}>
                    Back
                  </Button>
                  <Button type="button" disabled={saving} onClick={handleComplete} className="flex-1">
                    {saving ? "Setting up…" : "Enter dashboard"}
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
