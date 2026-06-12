import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocument, LegalSection } from "@/components/marketing/LegalDocument";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Refund Policy",
  description: `Subscription refunds and cancellations for ${LEGAL.productName}.`,
};

const APPROVED_REFUND_REASONS = [
  "You were charged but could not access paid features due to a verified technical issue on our side.",
  "Duplicate or erroneous charge for the same subscription period.",
  "Accidental purchase of the wrong plan tier (e.g. Team instead of Pro) where no meaningful paid usage occurred.",
  "Material outage or unavailability of core paid features for a sustained period during your billing cycle.",
  "Significant mismatch between advertised plan entitlements at checkout and what was delivered in your account.",
  "Unauthorized transaction on your payment method (subject to verification and cooperation with Lemon Squeezy).",
  "You cancelled within the refund window but were charged again due to a billing system error.",
  "Enterprise or custom agreement terms explicitly provide a refund (per your contract).",
];

export default function RefundPolicyPage() {
  return (
    <LegalDocument title="Refund Policy">
      <LegalSection title="1. Overview">
        <p>
          This Refund Policy describes how <strong>{LEGAL.companyName}</strong> handles refunds for
          paid subscriptions to <strong>{LEGAL.productName}</strong>. It supplements our{" "}
          <Link href="/legal/terms" className="text-[var(--color-accent)] hover:underline">
            Terms of Service
          </Link>
          .
        </p>
        <p>
          <strong>Free trial:</strong> New accounts receive a {LEGAL.trialDays}-day in-product trial
          without payment. The trial does not require a refund because no subscription charge applies
          unless you upgrade to a paid plan.
        </p>
      </LegalSection>

      <LegalSection title="2. Payment processor">
        <p>
          Paid subscriptions are processed by <strong>Lemon Squeezy</strong>. Your receipt, tax
          documents, and payment method updates are managed through Lemon Squeezy’s checkout and
          customer portal. We coordinate refunds through our billing systems and Lemon Squeezy where
          applicable.
        </p>
      </LegalSection>

      <LegalSection title="3. Refund window">
        <p>
          You may request a refund within <strong>{LEGAL.refundWindowDays} calendar days</strong> of
          the initial charge for a new paid subscription or the first charge after a plan upgrade,
          subject to approval as described below.
        </p>
        <p>
          Renewal charges (second month onward) are generally non-refundable except where required by
          law or where we approve an exceptional case (e.g. duplicate billing error).
        </p>
      </LegalSection>

      <LegalSection title="4. How to request a refund">
        <p>
          Email{" "}
          <a href={`mailto:${LEGAL.contactEmail}`} className="text-[var(--color-accent)] hover:underline">
            {LEGAL.contactEmail}
          </a>{" "}
          from the address on your account with:
        </p>
        <ul>
          <li>Account email and plan name</li>
          <li>Date and amount of the charge</li>
          <li>Reason for the request (see approved reasons below)</li>
          <li>Any relevant screenshots or invoice references</li>
        </ul>
        <p>
          We aim to respond within five (5) business days. Approved refunds are issued to the
          original payment method where possible; timing depends on your bank or card issuer.
        </p>
      </LegalSection>

      <LegalSection title="5. Approved reasons (examples)">
        <p>
          Refunds are granted at LifeOS’s discretion when the request falls within the{" "}
          {LEGAL.refundWindowDays}-day window and meets one or more of the following. This list is
          illustrative, not exhaustive:
        </p>
        <ul>
          {APPROVED_REFUND_REASONS.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
        <p>
          We may deny requests that fall outside this window, show substantial paid usage without a
          qualifying issue, or appear abusive (e.g. repeated sign-up and refund cycles).
        </p>
      </LegalSection>

      <LegalSection title="6. Cancellations (no refund required)">
        <p>
          You may cancel a paid subscription at any time from{" "}
          <strong>Settings → Billing → Manage subscription</strong> (Lemon Squeezy customer portal).
          Cancellation stops future renewals; you typically retain access through the end of the
          current paid period unless otherwise stated at checkout.
        </p>
        <p> Cancelling does not automatically trigger a refund for the current period unless approved under Section 3–5. </p>
      </LegalSection>

      <LegalSection title="7. Chargebacks">
        <p>
          If you dispute a charge with your bank instead of contacting us, we may suspend your account
          while the dispute is investigated. We encourage you to email{" "}
          <a href={`mailto:${LEGAL.contactEmail}`} className="text-[var(--color-accent)] hover:underline">
            {LEGAL.contactEmail}
          </a>{" "}
          first so we can resolve the issue quickly.
        </p>
      </LegalSection>

      <LegalSection title="8. Enterprise and custom plans">
        <p>
          Refunds for Enterprise or custom contracts follow the written agreement with{" "}
          {LEGAL.companyName}. Contact your account representative or{" "}
          <a href={`mailto:${LEGAL.contactEmail}`} className="text-[var(--color-accent)] hover:underline">
            {LEGAL.contactEmail}
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection title="9. Changes">
        <p>
          We may update this Refund Policy by posting a revised version on this page. The “Last
          updated” date at the top reflects the current version.
        </p>
      </LegalSection>

      <LegalSection title="10. Governing law">
        <p>
          This Refund Policy is governed by the laws of the {LEGAL.governingLaw}, consistent with our
          Terms of Service.
        </p>
      </LegalSection>
    </LegalDocument>
  );
}
