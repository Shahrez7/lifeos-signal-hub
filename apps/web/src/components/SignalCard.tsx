import Link from "next/link";
import { clsx } from "clsx";
import { Lock, ExternalLink, TrendingUp, Sparkles } from "lucide-react";
import { ScoreBar } from "./ScoreBar";
import { SourceLogo } from "./SourceLogo";
import { Card, CardContent } from "./ui/card";
import { StatusBadge } from "./ui/status-badge";
import { LinkButton } from "./ui/link-button";
import type { SignalRow } from "@/lib/signals";

const CATEGORY_VARIANT: Record<string, "default" | "info" | "success" | "warning" | "ai"> = {
  Infrastructure: "info",
  Agents: "ai",
  OSS: "success",
  Enterprise: "warning",
  LLMs: "ai",
  Uncategorized: "default",
};

type Props = {
  signal: SignalRow;
  gated?: boolean;
  whyItMatters?: string;
  operatorAction?: string;
  linkable?: boolean;
  actions?: React.ReactNode;
  featured?: boolean;
};

export function SignalCard({
  signal,
  gated = false,
  whyItMatters,
  operatorAction,
  linkable = true,
  actions,
  featured = false,
}: Props) {
  const catVariant = CATEGORY_VARIANT[signal.category] ?? "default";
  const trendUp = (signal.score ?? 0) >= 70;
  const hasScore = signal.score != null;

  const titleEl = linkable ? (
    <Link
      href={`/app/signals/${signal.id}`}
      className="text-lg font-semibold text-[var(--color-foreground)] hover:text-[var(--color-accent)] transition line-clamp-2 leading-snug"
    >
      {signal.title}
    </Link>
  ) : (
    <span className="text-lg font-semibold text-[var(--color-foreground)] line-clamp-2 leading-snug">{signal.title}</span>
  );

  return (
    <Card
      className={clsx(
        "group overflow-hidden",
        featured && "ring-1 ring-[var(--color-accent)]/25 border-[var(--color-accent)]/30 bg-gradient-to-br from-white to-[var(--color-accent-muted)]/40",
      )}
    >
      <CardContent className="py-5">
        <div className="flex gap-4">
          {/* LEFT — source */}
          <div className="shrink-0 flex flex-col items-center gap-2">
            <SourceLogo source={signal.source} />
            <ScoreBar score={signal.score} />
          </div>

          {/* CENTER — content */}
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge variant={catVariant}>{signal.category}</StatusBadge>
              {trendUp && (
                <StatusBadge variant="warning" className="normal-case tracking-normal">
                  <TrendingUp className="size-3 mr-0.5 inline" />
                  Rising
                </StatusBadge>
              )}
              {whyItMatters && (
                <StatusBadge variant="ai" className="normal-case tracking-normal">
                  <Sparkles className="size-3 mr-0.5 inline" />
                  AI analyzed
                </StatusBadge>
              )}
              <span className="ml-auto text-[13px] text-[var(--color-muted-foreground)]">{signal.date}</span>
            </div>

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">{titleEl}</div>
              {signal.url && (
                <a
                  href={signal.url}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 opacity-0 group-hover:opacity-100 transition p-2 rounded-lg hover:bg-[var(--color-muted)] text-[var(--color-muted-foreground)] hover:text-[var(--color-accent)]"
                  title="Open source"
                >
                  <ExternalLink className="size-4" />
                </a>
              )}
            </div>

            {signal.summary && (
              <p className="text-[15px] text-[var(--color-muted-foreground)] leading-relaxed line-clamp-2">
                {signal.summary}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2 text-[13px]">
              <span className="px-2 py-0.5 rounded-md bg-[var(--color-muted)] text-[var(--color-muted-foreground)]">
                {signal.source}
              </span>
              {hasScore ? (
                <span className="px-2 py-0.5 rounded-md border border-[var(--color-border)] text-[var(--color-muted-foreground)]">
                  Confidence {signal.score}%
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-md border border-dashed border-[var(--color-border)] text-[var(--color-muted-foreground)]">
                  Scoring pending
                </span>
              )}
            </div>

            {whyItMatters && (
              <div className="rounded-[var(--radius-lg)] border border-[var(--color-ai)]/15 bg-[var(--color-ai-muted)]/60 px-4 py-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-ai)] mb-1 flex items-center gap-1">
                  <Sparkles className="size-3" />
                  Why it matters
                </div>
                <p className="text-[15px] text-[var(--color-foreground)] leading-relaxed">{whyItMatters}</p>
              </div>
            )}

            {(operatorAction || gated) && (
              <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-muted)]/30 px-4 py-3 relative">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-foreground)]">
                    Operator action
                  </span>
                  {gated && <StatusBadge variant="ai">Pro</StatusBadge>}
                </div>
                {gated ? (
                  <div className="relative min-h-[2.5rem]">
                    <p className="text-[15px] blur-locked">
                      {operatorAction ?? "Personalized next step for your role — unlock with Pro."}
                    </p>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <LinkButton href="/pricing" variant="secondary" className="text-xs h-9">
                        <Lock className="size-3" />
                        Unlock
                      </LinkButton>
                    </div>
                  </div>
                ) : (
                  <p className="text-[15px] text-[var(--color-foreground)] leading-relaxed">{operatorAction}</p>
                )}
              </div>
            )}
          </div>

          {linkable && (
            <div className="hidden lg:flex shrink-0 flex-col items-end opacity-0 group-hover:opacity-100 transition pt-1">
              <Link
                href={`/app/signals/${signal.id}`}
                className="text-xs font-semibold text-[var(--color-accent)] hover:underline px-2 py-1 rounded-lg border border-[var(--color-border)] hover:bg-[var(--color-muted)]"
              >
                View signal
              </Link>
              {actions}
            </div>
          )}
        </div>

        {actions && (
          <div className="flex lg:hidden gap-2 pt-3 mt-3 border-t border-[var(--color-border)]">{actions}</div>
        )}
      </CardContent>
    </Card>
  );
}
