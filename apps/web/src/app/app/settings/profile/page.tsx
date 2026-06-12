import type { Metadata } from "next";
import { requireSession } from "@/lib/auth/session";
import { getOrCreateProfile } from "@/lib/entitlements";
import { ProfileForm } from "./ProfileForm";

export const metadata: Metadata = { title: "Profile Settings" };
export const dynamic = "force-dynamic";

export default async function ProfileSettingsPage() {
  const session = await requireSession();
  const userId = session.user.id;
  const profile = await getOrCreateProfile(userId);
  const user = session.user;

  return (
    <>
      <h2 className="font-mono text-[10px] text-[var(--color-muted-foreground)] tracking-widest">PROFILE</h2>

      <div className="border border-[var(--color-border)] bg-[var(--color-card)] p-5 space-y-3">
        <div className="font-mono text-[10px] text-[var(--color-muted-foreground)] tracking-widest mb-3">ACCOUNT</div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <div className="font-mono text-[10px] text-[var(--color-muted-foreground)] mb-1">NAME</div>
            <div className="text-sm text-[var(--color-foreground)]">{user.name ?? "—"}</div>
          </div>
          <div>
            <div className="font-mono text-[10px] text-[var(--color-muted-foreground)] mb-1">EMAIL</div>
            <div className="text-sm text-[var(--color-foreground)]">{user.email ?? "—"}</div>
          </div>
        </div>
        <div className="font-mono text-[10px] text-[var(--color-muted-foreground)] pt-2">
          Update your name and password from the account menu or sign-in page.
        </div>
      </div>

      <ProfileForm initialPersona={profile.persona} />
    </>
  );
}
