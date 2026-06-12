import { Users, Zap } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/link-button";

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;

  return (
    <div className="min-h-dvh bg-[var(--color-background)] flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <div className="flex items-center justify-center gap-2 mb-6">
            <div className="flex size-10 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-primary)] text-[var(--color-primary-foreground)]">
              <Zap className="size-5" />
            </div>
            <span className="text-lg font-semibold text-[var(--color-foreground)]">LifeOS Signals</span>
          </div>
        </div>

        <Card>
          <CardContent className="pt-8 pb-8 space-y-6">
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-full bg-[var(--color-accent-muted)] flex items-center justify-center">
                <Users className="size-5 text-[var(--color-accent)]" />
              </div>
              <div>
                <p className="text-xs font-medium text-[var(--color-muted-foreground)]">Team invitation</p>
                <h1 className="font-semibold text-xl text-[var(--color-foreground)] mt-0.5">You&apos;ve been invited</h1>
              </div>
            </div>

            <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-muted)]/50 p-4">
              <p className="text-xs text-[var(--color-muted-foreground)] mb-1">Workspace</p>
              <p className="text-sm font-medium text-[var(--color-foreground)]">Team workspace</p>
              <p className="text-xs text-[var(--color-muted-foreground)] mt-1">Team plan · up to 10 seats</p>
            </div>

            <p className="text-sm text-[var(--color-muted-foreground)]">
              Joining gives you access to shared watchlists, team intelligence digests, and the full Pro feature set.
            </p>

            <div className="space-y-2">
              <LinkButton href={`/sign-up?invite=${token}`} className="w-full">
                Accept invitation
              </LinkButton>
              <LinkButton href={`/sign-in?invite=${token}`} variant="secondary" className="w-full">
                I already have an account
              </LinkButton>
            </div>

            <p className="text-xs text-[var(--color-muted-foreground)] text-center font-mono">
              Invitation: {token.slice(0, 8)}…
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
