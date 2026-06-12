import type { Metadata } from "next";
import { Navbar } from "@/components/Navbar";
import { SiteFooter } from "@/components/marketing/SiteFooter";

export const metadata: Metadata = {
  robots: { index: true, follow: true },
};

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh flex flex-col bg-[var(--color-background)]">
      <Navbar />
      <main className="flex-1">
        <div className="mx-auto w-full max-w-3xl px-6 py-12 md:py-16">{children}</div>
      </main>
      <SiteFooter />
    </div>
  );
}
