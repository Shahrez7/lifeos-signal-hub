import type { Metadata } from "next";
import { requireSession } from "@/lib/auth/session";
import { getSavedSignals, getAnalysesBySignalIds } from "@/lib/signals";
import { attachIntelligence, type Persona } from "@/lib/signal-intelligence";
import { checkEntitlement, getOrCreateProfile } from "@/lib/entitlements";
import { SignalCard } from "@/components/SignalCard";
import { SaveButton } from "@/components/SaveButton";
import { Bookmark } from "lucide-react";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Saved Signals" };
export const dynamic = "force-dynamic";

export default async function SavedPage() {
  const session = await requireSession();
  const userId = session.user.id;

  const [rawSignals, hasOperatorActions, profile] = await Promise.all([
    getSavedSignals(userId),
    checkEntitlement(userId, "hasOperatorActions"),
    getOrCreateProfile(userId),
  ]);

  const analysisMap = await getAnalysesBySignalIds(rawSignals.map((s) => s.id)).catch(() => new Map());
  const persona = (profile.persona as Persona) ?? "founder";
  const signals = attachIntelligence(rawSignals, analysisMap, persona);

  return (
    <PageContainer>
      <PageHeader
        title="Saved"
        description={`${signals.length} bookmarked signal${signals.length !== 1 ? "s" : ""} for quick reference.`}
      />

      <div className="space-y-3">
        {signals.map((s) => (
          <SignalCard
            key={s.id}
            signal={s}
            linkable
            gated={!hasOperatorActions}
            whyItMatters={s.whyItMatters}
            operatorAction={s.operatorAction}
            actions={<SaveButton signalId={s.id} initialSaved />}
          />
        ))}
      </div>

      {signals.length === 0 && (
        <EmptyState
          icon={<Bookmark className="size-10" />}
          title="Nothing saved yet"
          description="Save signals from your feed to build a personal shortlist of opportunities."
        />
      )}
    </PageContainer>
  );
}
