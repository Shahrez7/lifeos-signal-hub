import { redirect } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { AuthForm } from "@/components/AuthForm";
import { getServerSession } from "@/lib/auth/session";
import { getOrCreateProfile } from "@/lib/entitlements";
import { safeCallbackUrl } from "@/lib/auth-redirect";
import { SiteFooter } from "@/components/marketing/SiteFooter";

export const dynamic = "force-dynamic";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const session = await getServerSession();
  const { callbackUrl } = await searchParams;
  if (session) {
    const profile = await getOrCreateProfile(session.user.id);
    if (!profile.onboardingCompleted) redirect("/onboarding");
    redirect(safeCallbackUrl(callbackUrl, "/app/feed"));
  }

  return (
    <main className="min-h-screen bg-[var(--color-background)]">
      <Navbar />
      <div className="max-w-md mx-auto px-4 py-16">
        <AuthForm mode="signin" redirectTo={safeCallbackUrl(callbackUrl, "/app/feed")} />
      </div>
      <SiteFooter />
    </main>
  );
}
