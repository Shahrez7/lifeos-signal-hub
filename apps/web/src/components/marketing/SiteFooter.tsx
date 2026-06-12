import Link from "next/link";
import { Zap } from "lucide-react";
import { LEGAL } from "@/lib/legal";

export function SiteFooter({ className }: { className?: string }) {
  const year = new Date().getFullYear();

  return (
    <footer
      className={`border-t border-[var(--color-border)] bg-white ${className ?? ""}`}
    >
      <div className="mx-auto max-w-7xl px-6 py-10">
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div className="max-w-sm">
            <div className="flex items-center gap-2 font-semibold text-[var(--color-foreground)]">
              <Zap className="size-4 text-[var(--color-accent)]" />
              {LEGAL.productName}
            </div>
            <p className="mt-2 text-[13px] text-[var(--color-muted-foreground)] leading-relaxed">
              AI market intelligence for founders, agencies, and investors. Operated by{" "}
              {LEGAL.companyName}.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-8 text-[13px]">
            <div>
              <div className="font-semibold text-[var(--color-foreground)] mb-3">Product</div>
              <ul className="space-y-2 text-[var(--color-muted-foreground)]">
                <li>
                  <Link href="/feed" className="hover:text-[var(--color-foreground)] transition">
                    Live feed
                  </Link>
                </li>
                <li>
                  <Link href="/pricing" className="hover:text-[var(--color-foreground)] transition">
                    Pricing
                  </Link>
                </li>
                <li>
                  <Link href="/sign-up" className="hover:text-[var(--color-foreground)] transition">
                    Start free trial
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <div className="font-semibold text-[var(--color-foreground)] mb-3">Legal</div>
              <ul className="space-y-2 text-[var(--color-muted-foreground)]">
                <li>
                  <Link href="/legal/privacy" className="hover:text-[var(--color-foreground)] transition">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/legal/terms" className="hover:text-[var(--color-foreground)] transition">
                    Terms of Service
                  </Link>
                </li>
                <li>
                  <Link href="/legal/refunds" className="hover:text-[var(--color-foreground)] transition">
                    Refund Policy
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <div className="font-semibold text-[var(--color-foreground)] mb-3">Contact</div>
              <ul className="space-y-2 text-[var(--color-muted-foreground)]">
                <li>
                  <a
                    href={`mailto:${LEGAL.contactEmail}`}
                    className="hover:text-[var(--color-foreground)] transition"
                  >
                    {LEGAL.contactEmail}
                  </a>
                </li>
                <li>
                  <Link href="/sign-in" className="hover:text-[var(--color-foreground)] transition">
                    Sign in
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-[var(--color-border)] flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between text-[12px] text-[var(--color-muted-foreground)]">
          <span>
            © {year} {LEGAL.companyName}. All rights reserved.
          </span>
          <span>Governed by the laws of the {LEGAL.governingLaw}.</span>
        </div>
      </div>
    </footer>
  );
}
