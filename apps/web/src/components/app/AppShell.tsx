"use client";

import { AppSidebar } from "./AppSidebar";
import { AppTopBar } from "./AppTopBar";

export function AppShell({
  children,
  email,
  plan,
}: {
  children: React.ReactNode;
  email: string;
  plan: string;
}) {
  return (
    <div className="flex min-h-dvh bg-[var(--color-background)]">
      <AppSidebar plan={plan} email={email} />
      <div className="flex min-w-0 flex-1 flex-col">
        <AppTopBar email={email} plan={plan} />
        <main className="flex-1 overflow-x-hidden">{children}</main>
      </div>
    </div>
  );
}
