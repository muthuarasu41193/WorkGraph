/* Not reviewed by a lawyer. */

import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocument } from "@/components/legal/LegalDocument";
import { CONTACT_EMAIL, LEGAL_LAST_UPDATED, LEGAL_VERSION, PRIVACY_EMAIL } from "@/lib/legal";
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
      version={LEGAL_VERSION}
      lastUpdated={LEGAL_LAST_UPDATED}
      intro={
        <p>
          These terms govern your use of WorkGraph. By creating an account or using the service you
          agree to them. You must be 18 or older. Related:{" "}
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
          id: "contributions",
          title: "Interview reports and the question bank",
          content: (
            <>
              <p>
                You may send only what you experienced yourself, in your own words. Do not send
                anything you agreed to keep confidential, online test or take-home content, internal
                documents, screenshots, or other people&apos;s personal details.
              </p>
              <p>
                You give WorkGraph a free, worldwide, perpetual, irrevocable and sublicensable
                licence to edit, publish, and sell access to what you send, without your name. You
                are responsible for claims and losses that arise because your statements about it
                were untrue. Nothing is published until a person has reviewed it, and we may refuse
                or remove anything.
              </p>
              <p>
                Rewards have no cash value, cannot be transferred, are limited each month, and may
                be withdrawn if a report turns out to be false or copied.
              </p>
              <p>
                Questions come from candidates and from our own practice writing, as their label
                says. They are not endorsed or verified by any employer and we do not promise any
                will be asked. Company names and trademarks belong to their owners; we use them only
                to say which interview a question relates to. WorkGraph is not affiliated with those
                companies.
              </p>
            </>
          ),
        },
        {
          id: "complaints",
          title: "Removal requests and grievances",
          content: (
            <p>
              Anyone, with or without an account, can ask us to remove or correct content using the{" "}
              <Link className="text-brand underline-offset-4 hover:underline" href="/interview-vault/takedown">
                removal form
              </Link>{" "}
              or by emailing {CONTACT_EMAIL}. We acknowledge complaints within 24 hours and aim to
              resolve them within 7 days, and may hide content while we check.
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
              The service is provided &quot;as is.&quot; We do not warrant that a listing is still
              open, that a match score predicts hiring, that a question will be asked, or that
              third-party sources are complete. To the extent the law allows, we are not liable for
              indirect or consequential loss, and our total liability to you is limited to the
              greater of what you paid us in the last 12 months or ₹1,000. Nothing here removes a
              right you have under consumer law that cannot be excluded.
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
                If you buy a WorkGraph Pass by mistake, email {CONTACT_EMAIL} within 14 days of
                payment. Unused Pass days are refunded to the original payment method after we
                confirm the charge. A Pass that has already been used for paid features is not
                refundable for those days.
              </p>
              <p>
                A Company Sprint, where offered, is a one-time payment that opens one company for
                30 days from payment: its interview questions and checklists, the full Countdown
                plan for its jobs, and up to 100 answer feedbacks on its questions. It opens
                no other company, does not renew and does not promise that any question will be
                asked. If you buy one by mistake, email {CONTACT_EMAIL} within 14 days of payment and
                before using what it opened, and we refund it to the original payment method. After
                it has been used it is not refundable, except as the line below or the law requires.
              </p>
              <p>
                Where the Countdown is limited, a free account gets one Countdown a month with its
                first 3 days open. Answer feedback is written by AI, can be wrong and is not advice
                about your chances.
              </p>
              <p>
                For an Interview Vault guide that you cannot open or that was materially
                misrepresented, request a refund from the guide page within the window shown there.
                Requests are reviewed by a person. Charges taken twice, or taken without access
                being given, are refunded.
              </p>
            </>
          ),
        },
        {
          id: "contact",
          title: "Contact",
          content: (
            <p>
              Legal notices: {PRIVACY_EMAIL} (privacy) or {CONTACT_EMAIL}. These terms are governed
              by the laws of India, and the courts of India have jurisdiction, without limiting any
              right you have to bring a consumer complaint where you live.
            </p>
          ),
        },
      ]}
    />
  );
}
