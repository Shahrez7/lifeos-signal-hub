import { requireSession } from "@/lib/auth/session";
import { checkEntitlement } from "@/lib/entitlements";
import { SettingsNav } from "./SettingsNav";
import Link from "next/link";
import { PageContainer, PageHeader } from "@/components/ui/page-header";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const userId = session.user.id;
  const hasApiAccess = await checkEntitlement(userId, "hasApiAccess");

  return (
    <PageContainer>
      <PageHeader
        title="Settings"
        description="Profile, interests, billing, and API access for your workspace."
      />
      <div className="flex flex-col gap-8 lg:flex-row lg:gap-12">
        <SettingsNav hasApiAccess={hasApiAccess} />
        <div className="min-w-0 flex-1 max-w-2xl space-y-6">
          {children}
          <nav
            className="pt-8 mt-4 border-t border-[var(--color-border)] flex flex-wrap gap-x-4 gap-y-2 text-xs text-[var(--color-muted-foreground)]"
            aria-label="Legal"
          >
            <Link href="/legal/privacy" className="hover:text-[var(--color-foreground)] transition">
              Privacy
            </Link>
            <Link href="/legal/terms" className="hover:text-[var(--color-foreground)] transition">
              Terms
            </Link>
            <Link href="/legal/refunds" className="hover:text-[var(--color-foreground)] transition">
              Refunds
            </Link>
          </nav>
        </div>
      </div>
    </PageContainer>
  );
}
