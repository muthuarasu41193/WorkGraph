/* In force without a lawyer's review. Have one check it. */

import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocument } from "@/components/legal/LegalDocument";
import { PRIVACY_EMAIL } from "@/lib/legal";
import { routeShareMetadata } from "@/lib/seo";

const TITLE = "Terms of Service";
const DESCRIPTION = "Rules for using WorkGraph, including accounts, the Interview Vault, and acceptable use.";
const share = routeShareMetadata("/legal/terms");

export const metadata: Metadata = {
  title: `${TITLE} | WorkGraph`,
  description: DESCRIPTION,
  alternates: share.alternates,
  openGraph: { title: `${TITLE} | WorkGraph`, description: DESCRIPTION, url: share.openGraph?.url },
  twitter: { ...share.twitter, title: `${TITLE} | WorkGraph`, description: DESCRIPTION },
};

export default function TermsOfServicePage() {
  return (
    <LegalDocument
      title={TITLE}
      draft={false}
      version="1.0"
      lastUpdated="21 December 2026"
      intro={
        <p>
          These terms govern your use of WorkGraph. By creating an account or using the service you
          agree to them. Related:{" "}
          <Link className="text-brand underline-offset-4 hover:underline" href="/legal/seller-terms">
            Seller Terms
          </Link>
          ,{" "}
          <Link className="text-brand underline-offset-4 hover:underline" href="/legal/privacy">
            Privacy Policy
          </Link>{" "}
          and{" "}
          <Link className="text-brand underline-offset-4 hover:underline" href="/legal/acceptable-use">
            Acceptable Use
          </Link>
          .
        </p>
      }
      sections={[
        {
          id: "the-service",
          title: "The service",
          content: (
            <p>
              WorkGraph helps jobseekers discover listings, organize applications, score a resume
              against a job description, and buy or sell interview guides. Career scores and match
              percentages are estimates, not guarantees of interviews or offers. We may change or
              discontinue features with reasonable notice where the change is material.
            </p>
          ),
        },
        {
          id: "accounts",
          title: "Accounts",
          content: (
            <p>
              You must provide accurate registration details and keep credentials confidential. You
              are responsible for activity under your account. We may suspend an account that
              violates these terms or the Acceptable Use Policy, or that presents a security risk.
              You can request deletion as described in the Privacy Policy.
            </p>
          ),
        },
        {
          id: "your-content",
          title: "Your content",
          content: (
            <p>
              You retain rights in resumes, profile text, and interview guides you upload. You grant
              WorkGraph a limited licence to host, parse, display, and process that content solely
              to provide the features you use (including sending resume-derived text to listed AI
              subprocessors). Marketplace guides you publish may be shown to other signed-in users
              who purchase or preview them.
            </p>
          ),
        },
        {
          id: "interview-vault",
          title: "Interview Vault marketplace",
          content: (
            <p>
              Payments, when enabled, are processed by a licensed payment provider named at checkout.
              Guides are written by sellers, who are responsible for them and accept the Seller Terms before
              publishing. WorkGraph hosts them as an intermediary and does not verify or guarantee their
              accuracy. We may remove listings that appear fraudulent, unlawful or in breach of these terms.
            </p>
          ),
        },
        {
          id: "acceptable-use",
          title: "Acceptable use",
          content: (
            <p>
              You must follow the{" "}
              <Link className="text-brand underline-offset-4 hover:underline" href="/legal/acceptable-use">
                Acceptable Use Policy
              </Link>
              . Scraping, account sharing, uploading others&apos; resumes without authority, or using
              the service to discriminate in hiring is prohibited.
            </p>
          ),
        },
        {
          id: "disclaimers",
          title: "Disclaimers and limitation of liability",
          content: (
            <p>
              The service is provided &quot;as is&quot;. We do not warrant that a listing is still open, that a
              match score predicts hiring, that third-party job sources are complete, or that a guide is
              accurate. To the extent the law allows, WorkGraph is not liable for indirect or lost-profit
              losses, and its total liability to you is limited to the greater of Rs 1,000 and what you paid
              us in the previous three months. Nothing here removes a right that consumer law gives you.
            </p>
          ),
        },
        {
          id: "termination",
          title: "Termination",
          content: (
            <p>
              You may stop using WorkGraph and request account deletion at any time. We may
              terminate or suspend access for breach, unpaid fees, or legal risk. Upon termination
              we delete or anonymize personal data as described in the Privacy Policy, except where
              we must retain records (for example a pending payment dispute).
            </p>
          ),
        },
        {
          id: "payments-and-refunds",
          title: "Payments and refunds",
          content: (
            <>
              <p>
                WorkGraph Pass and Interview Vault unlocks are one-time payments processed by
                Razorpay. Passes do not auto-renew. Razorpay receives the payment details you enter
                at checkout. We do not send resume files or resume text to Razorpay. Pass access
                lasts until the expiry date shown after payment and in settings. Vault content
                unlocks only after payment is verified.
              </p>
              <p>
                Seller earnings on the Interview Vault are tracked from verified purchases.
                Payouts are handled manually by WorkGraph for now.
              </p>
              <p>
                Interview Vault: ask for a refund within 14 days if a guide cannot be opened or is
                materially different from its description. WorkGraph Pass: ask within 7 days if you were
                charged twice, or paid and did not get access. A Pass that is working is not refundable.
                Write to contact@getworkgraph.com with your payment reference. Approved refunds go back the
                way you paid.
              </p>
            </>
          ),
        },
        {
          id: "complaints",
          title: "Complaints and takedowns",
          content: (
            <p>
              To report content that breaks a law, a confidentiality duty or your rights, write to our
              Grievance Officer at contact@getworkgraph.com with the page address and the reason. We
              acknowledge within 24 hours and aim to resolve it within 7 days, and may hide content
              while we check.
            </p>
          ),
        },
        {
          id: "contact",
          title: "Contact and governing law",
          content: (
            <p>
              Legal notices: {PRIVACY_EMAIL} (privacy) or contact@getworkgraph.com. Indian law governs
              these terms, and the courts in India have jurisdiction.
            </p>
          ),
        },
      ]}
    />
  );
}
