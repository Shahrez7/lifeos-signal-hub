import { redirect } from "next/navigation";
import { getOrCreateProfile, getUserPlan } from "@/lib/entitlements";
import { requireSession } from "@/lib/auth/session";
import { AppLayoutClient } from "@/components/app/AppLayoutClient";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const userId = session.user.id;
  const profile = await getOrCreateProfile(userId);

  if (!profile.onboardingCompleted) redirect("/onboarding");

  const plan = await getUserPlan(userId);

  return (
    <AppLayoutClient userId={userId} email={session.user.email} plan={plan}>
      {children}
    </AppLayoutClient>
  );
}
