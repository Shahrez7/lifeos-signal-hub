import { redirect } from "next/navigation";
import { OnboardingClient } from "./OnboardingClient";
import { getServerSession } from "@/lib/auth/session";
import { getOrCreateProfile } from "@/lib/entitlements";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const session = await getServerSession();
  if (!session) redirect("/sign-in");

  const profile = await getOrCreateProfile(session.user.id);
  if (profile.onboardingCompleted) redirect("/app/feed");

  return <OnboardingClient />;
}
