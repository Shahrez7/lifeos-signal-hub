import type { Metadata } from "next";
import { requireSession } from "@/lib/auth/session";
import { getOrCreateProfile } from "@/lib/entitlements";
import { NewsletterForm } from "./NewsletterForm";

export const metadata: Metadata = { title: "Newsletter Settings" };
export const dynamic = "force-dynamic";

export default async function NewsletterSettingsPage() {
  const session = await requireSession();
  const userId = session.user.id;
  const profile = await getOrCreateProfile(userId);

  return (
    <>
      <h2 className="font-mono text-[10px] text-[var(--color-muted-foreground)] tracking-widest">NEWSLETTER PREFERENCES</h2>
      <NewsletterForm initialFrequency={profile.newsletterFrequency} initialPersona={profile.persona} />
    </>
  );
}
