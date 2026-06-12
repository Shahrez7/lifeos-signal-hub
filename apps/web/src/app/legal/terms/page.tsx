import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocument, LegalSection } from "@/components/marketing/LegalDocument";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: `Terms governing use of ${LEGAL.productName} operated by ${LEGAL.companyName}.`,
};

export default function TermsOfServicePage() {
  return (
    <LegalDocument title="Terms of Service">
      <LegalSection title="1. Agreement">
        <p>
          These Terms of Service (“Terms”) are a binding agreement between you and{" "}
          <strong>{LEGAL.companyName}</strong> (“LifeOS,” “we,” “us”) for use of{" "}
          <strong>{LEGAL.productName}</strong> and related services (the “Service”) at{" "}
          {LEGAL.siteUrl}. By creating an account or using the Service, you agree to these Terms and
          our{" "}
          <Link href="/legal/privacy" className="text-[var(--color-accent)] hover:underline">
            Privacy Policy
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection title="2. Eligibility">
        <p>
          You must be at least 18 years old (or the age of majority in your jurisdiction) and able
          to form a binding contract. You are responsible for ensuring your use complies with laws
          applicable to you.
        </p>
      </LegalSection>

      <LegalSection title="3. Accounts">
        <p>
          You must provide accurate registration information and keep credentials confidential. You
          are responsible for activity under your account. Notify us promptly at{" "}
          <a href={`mailto:${LEGAL.contactEmail}`} className="text-[var(--color-accent)] hover:underline">
            {LEGAL.contactEmail}
          </a>{" "}
          if you suspect unauthorized access.
        </p>
        <p>
          We may suspend or terminate accounts that violate these Terms, pose security risk, or remain
          inactive for extended periods where permitted by law.
        </p>
      </LegalSection>

      <LegalSection title="4. Plans, trial, and billing">
        <p>
          <strong>Free trial.</strong> New accounts may receive a {LEGAL.trialDays}-day in-product
          trial with limited features. No payment is required for the trial unless you choose a paid
          plan.
        </p>
        <p>
          <strong>Paid plans.</strong> Subscriptions (Starter, Pro, Team, and any Enterprise
          arrangements) are billed through <strong>Lemon Squeezy</strong> or other written agreement.
          Fees, renewal terms, and taxes are shown at checkout. Subscriptions renew automatically
          until cancelled.
        </p>
        <p>
          <strong>Refunds.</strong> Paid subscription refunds are governed by our{" "}
          <Link href="/legal/refunds" className="text-[var(--color-accent)] hover:underline">
            Refund Policy
          </Link>
          .
        </p>
        <p>
          We may change pricing or plan features with reasonable notice. Continued use after changes
          take effect constitutes acceptance where permitted by law.
        </p>
      </LegalSection>

      <LegalSection title="5. The Service and intelligence content">
        <p>
          {LEGAL.productName} provides AI-assisted market signals, analyses, trends, and related
          materials for informational purposes. Content is not investment, legal, tax, or
          professional advice. You are solely responsible for decisions you make based on the Service.
        </p>
        <p>
          We do not guarantee accuracy, completeness, timeliness, or fitness for a particular
          purpose. Signal scores, operator actions, and forecasts may be wrong or outdated.
        </p>
      </LegalSection>

      <LegalSection title="6. Acceptable use">
        <p>You agree not to:</p>
        <ul>
          <li>Violate laws or third-party rights</li>
          <li>Scrape, reverse engineer, or circumvent access controls or plan limits</li>
          <li>Resell, sublicense, or redistribute Service content without written permission</li>
          <li>Upload malware, probe systems, or interfere with Service operation</li>
          <li>Use the Service to build a competing product using bulk extracted data</li>
          <li>Misrepresent affiliation with LifeOS or impersonate others</li>
        </ul>
      </LegalSection>

      <LegalSection title="7. Intellectual property">
        <p>
          We own the Service, software, branding, and curated presentation. You receive a limited,
          non-exclusive, non-transferable license to use the Service during an active subscription or
          trial, subject to these Terms.
        </p>
        <p>
          Feedback you provide may be used by us without obligation. Do not remove proprietary
          notices from materials we provide.
        </p>
      </LegalSection>

      <LegalSection title="8. API and developer access">
        <p>
          API access is available on eligible paid plans. API use is subject to rate limits,
          authentication requirements, and acceptable use. We may revoke API keys for abuse or security
          reasons.
        </p>
      </LegalSection>

      <LegalSection title="9. Third-party services">
        <p>
          The Service integrates with third parties (including Lemon Squeezy and data sources). Their
          terms and privacy practices apply to those interactions. We are not responsible for
          third-party sites or services.
        </p>
      </LegalSection>

      <LegalSection title="10. Disclaimers">
        <p>
          THE SERVICE IS PROVIDED “AS IS” AND “AS AVAILABLE.” TO THE MAXIMUM EXTENT PERMITTED BY LAW,
          WE DISCLAIM ALL WARRANTIES, EXPRESS OR IMPLIED, INCLUDING MERCHANTABILITY, FITNESS FOR A
          PARTICULAR PURPOSE, AND NON-INFRINGEMENT.
        </p>
      </LegalSection>

      <LegalSection title="11. Limitation of liability">
        <p>
          TO THE MAXIMUM EXTENT PERMITTED BY LAW, LIFEOS AND ITS OFFICERS, DIRECTORS, EMPLOYEES, AND
          AGENTS WILL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE
          DAMAGES, OR ANY LOSS OF PROFITS, DATA, OR GOODWILL, ARISING FROM OR RELATED TO THE SERVICE.
        </p>
        <p>
          OUR TOTAL LIABILITY FOR ANY CLAIM ARISING OUT OF THESE TERMS OR THE SERVICE WILL NOT EXCEED
          THE GREATER OF (A) AMOUNTS YOU PAID US IN THE TWELVE (12) MONTHS BEFORE THE CLAIM OR (B)
          ONE HUNDRED U.S. DOLLARS (USD $100).
        </p>
        <p>
          Some jurisdictions do not allow certain limitations; in those cases, our liability is limited
          to the fullest extent permitted by law.
        </p>
      </LegalSection>

      <LegalSection title="12. Indemnification">
        <p>
          You will defend and indemnify LifeOS against claims, damages, and expenses (including
          reasonable attorneys’ fees) arising from your misuse of the Service or violation of these
          Terms, except to the extent caused by our gross negligence or willful misconduct.
        </p>
      </LegalSection>

      <LegalSection title="13. Dispute resolution and governing law">
        <p>
          These Terms are governed by the laws of the {LEGAL.governingLaw}, without regard to
          conflict-of-law rules. Any dispute arising from these Terms or the Service will be brought
          exclusively in the state or federal courts located in Delaware, and you consent to personal
          jurisdiction in those courts.
        </p>
        <p>
          Before filing suit, you agree to contact us at{" "}
          <a href={`mailto:${LEGAL.contactEmail}`} className="text-[var(--color-accent)] hover:underline">
            {LEGAL.contactEmail}
          </a>{" "}
          and attempt good-faith resolution for thirty (30) days.
        </p>
      </LegalSection>

      <LegalSection title="14. Changes and termination">
        <p>
          We may modify these Terms by posting an updated version. If you continue using the Service
          after the effective date, you accept the revised Terms where allowed by law.
        </p>
        <p>
          You may stop using the Service at any time. We may suspend or terminate access for breach,
          risk, or discontinuation of the Service with notice where practicable.
        </p>
      </LegalSection>

      <LegalSection title="15. Contact">
        <p>
          {LEGAL.companyName}
          <br />
          Email:{" "}
          <a href={`mailto:${LEGAL.contactEmail}`} className="text-[var(--color-accent)] hover:underline">
            {LEGAL.contactEmail}
          </a>
        </p>
      </LegalSection>
    </LegalDocument>
  );
}
