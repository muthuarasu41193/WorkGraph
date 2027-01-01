/* LEGAL REVIEW REQUIRED — DO NOT SHIP WITHOUT COUNSEL SIGN-OFF. */

import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocument, LegalTable } from "@/components/legal/LegalDocument";
import { accountDataRights } from "@/lib/account/privacy-copy";
import {
  BACKUP_RETENTION_SENTENCE,
  DATA_CATEGORIES,
  LEGAL_LAST_UPDATED,
  LEGAL_VERSION,
  PRIVACY_EMAIL,
  SUBPROCESSORS,
} from "@/lib/legal";
import { routeShareMetadata } from "@/lib/seo";

const TITLE = "Privacy Policy";
const DESCRIPTION =
  "How WorkGraph collects, uses, stores, and shares personal data, including resume content and automated matching.";
const share = routeShareMetadata("/legal/privacy");

export const metadata: Metadata = {
  title: `${TITLE} | WorkGraph`,
  description: DESCRIPTION,
  alternates: share.alternates,
  openGraph: { title: `${TITLE} | WorkGraph`, description: DESCRIPTION, url: share.openGraph?.url },
  twitter: { ...share.twitter, title: `${TITLE} | WorkGraph`, description: DESCRIPTION },
};

export default function PrivacyPolicyPage() {
  const rights = accountDataRights();
  return (
    <LegalDocument
      title={TITLE}
      draft={false}
      version={LEGAL_VERSION}
      lastUpdated={LEGAL_LAST_UPDATED}
      intro={
        <>
          <p>
            This policy describes how WorkGraph (&quot;we&quot;, &quot;us&quot;) processes personal data when
            you use getworkgraph.com and related apps. WorkGraph is for people aged 18 or older. In
            India we process personal data with your consent or for the other uses the Digital
            Personal Data Protection Act, 2023 allows; you can withdraw consent, ask to access,
            correct or erase your data, nominate someone to act for you, and complain to us and then
            to the Data Protection Board of India.
          </p>
          <p>
            Privacy requests:{" "}
            <a className="text-brand underline-offset-4 hover:underline" href={`mailto:${PRIVACY_EMAIL}`}>
              {PRIVACY_EMAIL}
            </a>
            . Related documents:{" "}
            <Link className="text-brand underline-offset-4 hover:underline" href="/legal/cookies">
              Cookie Policy
            </Link>
            ,{" "}
            <Link className="text-brand underline-offset-4 hover:underline" href="/legal/terms">
              Terms
            </Link>
            , and{" "}
            <Link className="text-brand underline-offset-4 hover:underline" href="/legal/dpa">
              DPA
            </Link>
            .
          </p>
        </>
      }
      sections={[
        {
          id: "who-we-are",
          title: "Who we are",
          content: (
            <>
              <p>
                WorkGraph is a job-intelligence product operated from the public site at
                getworkgraph.com. For most jobseeker accounts we act as a <strong>controller</strong> of
                the personal data you submit. When an employer customer asks us to process candidate
                data on their instructions, we act as a <strong>processor</strong> under the{" "}
                <Link className="text-brand underline-offset-4 hover:underline" href="/legal/dpa">
                  Data Processing Addendum
                </Link>
                .
              </p>
            </>
          ),
        },
        {
          id: "data-we-collect",
          title: "Categories of personal data collected",
          content: (
            <>
              <p>We collect the following categories. We do not require you to provide special-category data (for example health, religion, or trade-union membership) and our matching features are not designed to infer protected characteristics.</p>
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  <strong>Account:</strong> name, email address, authentication identifiers, and
                  optional contact details you add to your profile.
                </li>
                <li>
                  <strong>Waitlist and contact form:</strong> the email address you put on the
                  waitlist, and the name, email address, subject and message you send through the
                  contact form. We use them to reply and to write to you about WorkGraph. No account
                  is needed; email {PRIVACY_EMAIL} to have them removed.
                </li>
                <li>
                  <strong>Resume content:</strong> files you upload, extracted text, skills, work
                  history, education, and links (LinkedIn, GitHub, portfolio).
                </li>
                <li>
                  <strong>Application activity:</strong> saved and tracked jobs, Interview Vault
                  listings you publish or buy, employer hiring-signal connections, and notes you
                  store in the product.
                </li>
                <li>
                  <strong>Reminders, ambassadors and device limit:</strong> if you turn on interview
                  reminders, a record that you said yes (and when), a secret unsubscribe link, and which
                  reminders were sent; we email your account address 3 days and 1 day before an
                  interview date in your tracker, and you can stop them with the link in each email or
                  on your Countdown page. If you apply as a campus ambassador, your college name and the
                  number of sign-ups through your link. Where the device limit is on, a random browser
                  id in a cookie; we store only a one-way hash of it, to count the browsers an account
                  uses. None of this is sold or shared for advertising.
                </li>
                <li>
                  <strong>Device / analytics:</strong> cookie consent stored in your browser, IP and
                  user-agent on security-relevant requests, and coarse usage needed to keep the
                  service running. We do not run a third-party advertising pixel. We count page
                  views in total, by day and type of page, and which website or campaign link a
                  visit came from, without a cookie or any identifier.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "purpose-and-lawful-basis",
          title: "Purpose and lawful basis",
          content: (
            <>
              <p>
                The table below shows why we use each kind of data. Labels such as
                &quot;contract&quot; and &quot;legitimate interests&quot; refer to GDPR Article 6 where it applies.
              </p>
              <LegalTable
                headers={["Category", "Purpose", "Lawful basis"]}
                rows={DATA_CATEGORIES.map((row) => [row.category, row.purpose, row.lawfulBasis])}
              />
            </>
          ),
        },
        {
          id: "subprocessors",
          title: "Named subprocessors",
          content: (
            <>
              <p>
                We use the following providers to operate WorkGraph. Resume files and profile text
                stay in our controlled stores except where a listed AI or hosting provider must
                process them to run a feature you use. Razorpay is the payment processor for the
                WorkGraph Pass and Interview Vault unlocks. Razorpay receives payment details only,
                never resume data. Payment
                records stay in our database after account deletion with the user id removed, for
                tax and accounting. We do not store card or UPI details.
              </p>
              <LegalTable
                headers={["Provider", "Purpose", "Hosting region"]}
                rows={SUBPROCESSORS.map((row) => [
                  row.name,
                  "purpose" in row ? row.purpose : row.function,
                  row.region,
                ])}
              />
            </>
          ),
        },
        {
          id: "international-transfers",
          title: "International transfer mechanism",
          content: (
            <>
              <p>
                WorkGraph is hosted with providers that store or process data in the United States.
                If you access the service from the EEA, UK, or Switzerland, that is an international
                transfer.
              </p>
              <p>
                The service is currently offered to people in India. Our providers process data under
                their own data protection terms, plus the security measures described in the DPA.
              </p>
            </>
          ),
        },
        {
          id: "retention",
          title: "Retention periods per data category",
          content: (
            <>
              <p>
                Production systems follow the periods below. {BACKUP_RETENTION_SENTENCE}
              </p>
              <LegalTable
                headers={["Category", "Retention period"]}
                rows={DATA_CATEGORIES.map((row) => [row.category, row.retention])}
              />
            </>
          ),
        },
        {
          id: "your-rights",
          title: "Data subject rights and how to exercise them",
          content: (
            <>
              <p>
                Depending on where you live, you may have rights to access, correct, delete, export
                (portability), restrict, or object to certain processing, and to withdraw consent.
              </p>
              <p>How to exercise them:</p>
              <ol className="list-decimal space-y-2 pl-5">
                <li>
                  <strong>Download my data.</strong> {rights.export}
                </li>
                <li>
                  <strong>Delete my account.</strong> {rights.deletion}
                  <ul className="mt-2 list-disc space-y-1 pl-5">
                    {rights.removed.map((item) => (
                      <li key={item}>Deleted: {item}</li>
                    ))}
                    {rights.unlinked.map((item) => (
                      <li key={item}>Unlinked and kept: {item}</li>
                    ))}
                    {rights.kept.map((item) => (
                      <li key={item}>Kept: {item}</li>
                    ))}
                  </ul>
                  <p className="mt-2">{rights.payments}</p>
                  <p className="mt-2">{rights.consent}</p>
                  <p className="mt-2">{rights.cascade}</p>
                  <p className="mt-2">{rights.backup}</p>
                </li>
                <li>
                  Profile fields can be edited on your profile. An application can be deleted in the
                  tracker. There is no separate control that deletes a resume while keeping the account.
                </li>
                <li>
                  Email{" "}
                  <a className="text-brand underline-offset-4 hover:underline" href={`mailto:${PRIVACY_EMAIL}`}>
                    {PRIVACY_EMAIL}
                  </a>{" "}
                  from the address on your account. State the right you want to exercise and enough
                  detail for us to locate your data. We will not ask you to paste a full resume in
                  that email if a less sensitive identifier will do.
                </li>
                <li>
                  We aim to respond within 30 days (or the statutory period that applies). We may
                  need to verify that the request comes from the account holder.
                </li>
              </ol>
              <p>You may also lodge a complaint with your local data protection authority.</p>
            </>
          ),
        },
        {
          id: "automated-matching",
          title: "How automated matching works and your right to object",
          content: (
            <>
              <p>
                WorkGraph scores how a job listing compares to skills and experience extracted from
                your profile or resume. Scores are <strong>estimates</strong>, not hiring
                probabilities, and they are not used to make a legal or similarly significant
                decision about you without a human (we are not an employer).
              </p>
              <p>
                Optional AI features (resume parse, ATS-style scoring, Talent Intelligence, cover
                letters) send resume-derived text to Groq to generate structured suggestions. You
                can refrain from uploading a resume and still browse public listings.
              </p>
              <p>
                If you send an interview report, its text (with email addresses, phone numbers and links
                removed) is sent to Groq to tidy the wording and flag names before a person reviews it.
              </p>
              <p>
                If you ask for feedback on a practice answer, the answer (with email addresses, phone
                numbers and links removed) is sent to Groq. We do not save the answer or the feedback,
                only that you made the request and when.
              </p>
              <p>
                If you are writing an Interview Vault guide and press Proofread, that part of your
                text is sent to Groq to fix spelling and grammar. We record only that you made the
                request and when.
              </p>
              <p>
                If you paste a job description to get practice questions and our question bank does not
                cover it, the text (with email addresses, phone numbers and links removed) is sent to Groq
                to write questions. We do not save the job description or the questions, only that you
                made the request, how many questions it gave and when. Your browser keeps the latest
                questions.
              </p>
              <p>
                <strong>Right to object:</strong> email {PRIVACY_EMAIL} with the subject line
                &quot;Object to automated matching&quot;. There is no switch that turns matching off
                while the account stays open. Deleting the account removes the profile, resume text,
                and stored scores used for matching. You can use the tracker with manually added jobs
                without uploading a resume.
              </p>
            </>
          ),
        },
        {
          id: "contact-and-representatives",
          title: "Contact and grievance redressal",
          content: (
            <>
              <p>
                Privacy requests:{" "}
                <a className="text-brand underline-offset-4 hover:underline" href={`mailto:${PRIVACY_EMAIL}`}>
                  {PRIVACY_EMAIL}
                </a>
                . General contact:{" "}
                <Link className="text-brand underline-offset-4 hover:underline" href="/#contact">
                  Contact
                </Link>
                .
              </p>
              <p>
                <strong>Grievances:</strong> email {PRIVACY_EMAIL} or use the{" "}
                <Link className="text-brand underline-offset-4 hover:underline" href="/interview-vault/takedown">
                  removal form
                </Link>
                . We acknowledge complaints within 24 hours and aim to resolve them within 7 days.
                {process.env.GRIEVANCE_OFFICER_NAME?.trim()
                  ? ` Grievance officer: ${process.env.GRIEVANCE_OFFICER_NAME.trim()}.`
                  : ""}
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
