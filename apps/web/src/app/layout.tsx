import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { PHProvider } from "@/components/PHProvider";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    template: "%s — LifeOS Signals",
    default: "LifeOS Signals — AI market intelligence for operators",
  },
  description:
    "Real-time AI signal intelligence for founders, agencies, and investors. Act on what's happening before it becomes obvious.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <body className="font-sans antialiased overflow-x-hidden" suppressHydrationWarning>
        <PHProvider>{children}</PHProvider>
      </body>
    </html>
  );
}
