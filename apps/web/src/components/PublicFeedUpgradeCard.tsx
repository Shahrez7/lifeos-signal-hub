import { Lock } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/link-button";

export function PublicFeedUpgradeCard({ inline = false }: { inline?: boolean }) {
  if (inline) {
    return (
      <Card data-testid="public-upgrade-card" className="border-[var(--color-accent)]/25 bg-[var(--color-accent-muted)]">
        <CardContent className="pt-5 flex items-start gap-4">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-card)] border border-[var(--color-border)]">
            <Lock className="size-5 text-[var(--color-accent)]" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-semibold text-[var(--color-foreground)] mb-1">
              You&apos;ve seen the preview — unlock the full feed
            </h2>
            <p className="text-sm text-[var(--color-muted-foreground)] mb-3">
              Operator actions, strategic implications, semantic search, watchlists, and the full archive.
            </p>
            <LinkButton href="/sign-up" className="h-9 px-4 text-xs">
              Start 3-day free trial
            </LinkButton>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card data-testid="public-upgrade-card" className="text-center border-[var(--color-accent)]/25 bg-[var(--color-accent-muted)]">
      <CardContent className="py-10 px-6">
        <h2 className="text-lg font-semibold text-[var(--color-foreground)] mb-2">
          This is 5% of what Pro members see.
        </h2>
        <p className="text-sm text-[var(--color-muted-foreground)] mb-5 max-w-md mx-auto">
          Pro unlocks operator actions, strategic implications, semantic search, watchlists, and the full signal archive.
        </p>
        <LinkButton href="/sign-up">Start free trial — 3 days</LinkButton>
      </CardContent>
    </Card>
  );
}
