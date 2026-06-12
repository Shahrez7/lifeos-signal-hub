import type { Metadata } from "next";
import { LegalDocument, LegalSection } from "@/components/marketing/LegalDocument";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `How ${LEGAL.companyName} collects, uses, and protects your data on ${LEGAL.productName}.`,
};

export default function PrivacyPolicyPage() {
  return (
    <LegalDocument title="Privacy Policy">
      <LegalSection title="1. Who we are">
        <p>
          <strong>{LEGAL.companyName}</strong> (“LifeOS,” “we,” “us”) operates{" "}
          <strong>{LEGAL.productName}</strong> at{" "}
          <a href={LEGAL.siteUrl} className="text-[var(--color-accent)] hover:underline">
            {LEGAL.siteUrl}
          </a>
          . This Privacy Policy explains how we handle personal information when you use our website,
          applications, and related services (collectively, the “Service”).
        </p>
        <p>
          Contact:{" "}
          <a href={`mailto:${LEGAL.contactEmail}`} className="text-[var(--color-accent)] hover:underline">
            {LEGAL.contactEmail}
          </a>
        </p>
      </LegalSection>

      <LegalSection title="2. Information we collect">
        <p>
          <strong>Account information.</strong> When you register, we collect your name, email address,
          and credentials (stored using industry-standard authentication practices). We may store
          preferences you provide during onboarding (persona, interests, newsletter settings).
        </p>
        <p>
          <strong>Usage and product data.</strong> We record how you interact with the Service — for
          example signals viewed, saved items, watchlists, plan tier, and feature usage — to operate
          the product, enforce plan limits, and improve relevance.
        </p>
        <p>
          <strong>Payment-related data.</strong> Paid subscriptions are processed by our payment
          partner <strong>Lemon Squeezy</strong>. We receive subscription status, customer identifiers,
          and billing metadata from Lemon Squeezy; we do not store full payment card numbers on our
          servers.
        </p>
        <p>
          <strong>Technical data.</strong> We automatically collect IP address, browser type, device
          information, and similar logs needed for security, debugging, and performance.
        </p>
        <p>
          <strong>Analytics.</strong> If enabled, we use privacy-focused product analytics (e.g.
          PostHog) to understand funnels and feature adoption. You can contact us if you have
          questions about analytics cookies or identifiers.
        </p>
      </LegalSection>

      <LegalSection title="3. How we use information">
        <ul>
          <li>Provide, maintain, and secure the Service</li>
          <li>Authenticate users and manage subscriptions and entitlements</li>
          <li>Personalize feeds, trends, and operator-facing intelligence</li>
          <li>Send product emails you opt into (e.g. newsletters)</li>
          <li>Respond to support requests and legal inquiries</li>
          <li>Detect abuse, fraud, and violations of our Terms</li>
          <li>Comply with applicable law and enforce our agreements</li>
        </ul>
      </LegalSection>

      <LegalSection title="4. Legal bases (where applicable)">
        <p>
          Depending on your location, we rely on contractual necessity (to deliver the Service you
          signed up for), legitimate interests (security, product improvement, analytics in
          proportionate form), and consent where required (e.g. certain marketing communications).
        </p>
      </LegalSection>

      <LegalSection title="5. Sharing and processors">
        <p>We do not sell your personal information. We share data only as needed with:</p>
        <ul>
          <li>
            <strong>Infrastructure providers</strong> (hosting, database, email delivery) under
            contractual confidentiality and security obligations
          </li>
          <li>
            <strong>Lemon Squeezy</strong> for checkout, subscriptions, and tax where applicable
          </li>
          <li>
            <strong>Analytics providers</strong> when enabled, subject to their policies and our
            configuration
          </li>
          <li>
            <strong>Professional advisers or authorities</strong> when required by law or to protect
            rights and safety
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="6. Retention">
        <p>
          We retain account and usage data while your account is active and for a reasonable period
          afterward for backups, legal compliance, and dispute resolution. You may request deletion
          subject to limits described in Section 7.
        </p>
      </LegalSection>

      <LegalSection title="7. Your rights and choices">
        <p>
          Depending on your jurisdiction, you may have rights to access, correct, delete, or export
          personal data, and to object to or restrict certain processing. Email{" "}
          <a href={`mailto:${LEGAL.contactEmail}`} className="text-[var(--color-accent)] hover:underline">
            {LEGAL.contactEmail}
          </a>{" "}
          with your request. We will verify your identity before acting.
        </p>
        <p>
          You can update profile and newsletter preferences in Settings. Cancel paid subscriptions via
          the billing portal linked from your account or through Lemon Squeezy.
        </p>
      </LegalSection>

      <LegalSection title="8. Security">
        <p>
          We use administrative, technical, and organizational measures appropriate to the nature of
          the data we process. No method of transmission or storage is 100% secure; we cannot
          guarantee absolute security.
        </p>
      </LegalSection>

      <LegalSection title="9. International users">
        <p>
          If you access the Service from outside the United States, your information may be
          processed in the U.S. and other countries where our providers operate, which may have
          different data protection laws than your home country.
        </p>
      </LegalSection>

      <LegalSection title="10. Children">
        <p>
          The Service is not directed to individuals under 16. We do not knowingly collect personal
          information from children. Contact us if you believe we have done so inadvertently.
        </p>
      </LegalSection>

      <LegalSection title="11. Changes">
        <p>
          We may update this Privacy Policy from time to time. We will post the revised version on
          this page with an updated “Last updated” date. Material changes may be communicated by
          email or in-product notice where appropriate.
        </p>
      </LegalSection>

      <LegalSection title="12. Governing law">
        <p>
          This Privacy Policy is governed by the laws of the {LEGAL.governingLaw}, without regard to
          conflict-of-law principles, except where mandatory local law provides otherwise.
        </p>
      </LegalSection>
    </LegalDocument>
  );
}
