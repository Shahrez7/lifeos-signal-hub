"use client";

import { PostHogIdentify } from "@/components/PostHogIdentify";
import { AppShell } from "./AppShell";

/** Single client boundary for /app layout — avoids multiple sibling client refs in RSC manifest. */
export function AppLayoutClient({
  children,
  email,
  plan,
  userId,
}: {
  children: React.ReactNode;
  email: string;
  plan: string;
  userId: string;
}) {
  return (
    <AppShell email={email} plan={plan}>
      <PostHogIdentify userId={userId} email={email} plan={plan} />
      {children}
    </AppShell>
  );
}
