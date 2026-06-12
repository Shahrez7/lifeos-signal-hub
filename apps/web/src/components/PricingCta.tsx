"use client";

import Link from "next/link";
import { cn } from "@/lib/cn";

type Props = {
  plan: "starter" | "pro" | "team";
  highlighted?: boolean;
  cta: string;
  signedIn: boolean;
};

export function PricingCta({ plan, highlighted, cta, signedIn }: Props) {
  const href = signedIn ? `/api/billing/checkout?plan=${plan}` : `/sign-up?plan=${plan}`;

  return (
    <Link
      href={href}
      className={cn(
        "mt-6 block text-center text-sm font-semibold py-3 rounded-[var(--radius-btn)] transition-all duration-200",
        highlighted
          ? "bg-white text-[var(--color-primary)] shadow-lg hover:-translate-y-0.5 hover:shadow-xl"
          : "border border-[var(--color-border)] bg-white text-[var(--color-foreground)] hover:bg-[var(--color-muted)] hover:-translate-y-0.5",
      )}
    >
      {cta}
    </Link>
  );
}
