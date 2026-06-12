import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { AuthForm } from "@/components/AuthForm";
import { ReferralCapture } from "@/components/ReferralCapture";
import { getServerSession } from "@/lib/auth/session";
import { getOrCreateProfile } from "@/lib/entitlements";
import { SiteFooter } from "@/components/marketing/SiteFooter";

export const dynamic = "force-dynamic";

export default async function SignUpPage() {
  const session = await getServerSession();
  if (session) {
    const profile = await getOrCreateProfile(session.user.id);
    redirect(profile.onboardingCompleted ? "/app/feed" : "/onboarding");
  }

  return (
    <main className="min-h-screen bg-[var(--color-background)]">
      <Suspense fallback={null}>
        <ReferralCapture />
      </Suspense>
      <Navbar />
      <div className="max-w-md mx-auto px-4 py-16">
        <AuthForm mode="signup" redirectTo="/onboarding" />
      </div>
      <SiteFooter />
    </main>
  );
}
