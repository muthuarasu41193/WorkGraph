/* Not reviewed by a lawyer. The owner chose to publish these at MVP stage (December 2026). */

export const LEGAL_VERSION = "1.0";
export const LEGAL_LAST_UPDATED = "21 December 2026";
export const CONTACT_EMAIL = "contact@getworkgraph.com";

/** Same backup window as the retention strings below. */
export const BACKUP_RETENTION_SENTENCE =
  "Encrypted backups typically rotate out within 30 days after deletion unless a legal hold applies.";
export const PRIVACY_EMAIL = "privacy@getworkgraph.com";

export const LEGAL_NAV = [
  { href: "/legal/privacy", label: "Privacy" },
  { href: "/legal/terms", label: "Terms" },
  { href: "/legal/cookies", label: "Cookies" },
  { href: "/legal/acceptable-use", label: "Acceptable use" },
  { href: "/legal/dpa", label: "DPA" },
  { href: "/legal/seller-terms", label: "Seller terms" },
] as const;

export type LegalTocItem = { href: string; title: string };

export type LegalHeading = { id: string; title: string };

export function tocFromSections(sections: readonly LegalHeading[]): LegalTocItem[] {
  return sections.map((section) => ({
    href: `#${section.id}`,
    title: section.title,
  }));
}

export const SUBPROCESSORS = [
  {
    name: "Supabase",
    function: "Authentication, PostgreSQL database, and object storage for resumes and profile files",
    region: "United States (AWS)",
  },
  {
    name: "Vercel",
    function: "Application hosting, edge network, and preview deployments",
    region: "United States / global edge",
  },
  {
    name: "Razorpay",
    purpose:
      "Payment processing for the WorkGraph Pass and Interview Vault unlocks. Receives payment details only, never resume data.",
    function:
      "Payment processing for the WorkGraph Pass and Interview Vault unlocks. Receives payment details only, never resume data.",
    region: "India",
  },
  {
    name: "Resend",
    function: "Transactional email (account, employer connection, and product notices)",
    region: "United States",
  },
  {
    name: "Groq",
    function: "Large-language-model inference for resume parse, ATS scoring, matching assistance, tidying interview reports, and feedback on practice answers",
    region: "United States",
  },
  {
    name: "Adzuna",
    function: "Jobs-API vendor used to ingest public job listings. We do not send resume files or account emails to Adzuna.",
    region: "United Kingdom / European Union (API); listing data cached in our US database",
  },
  {
    name: "Public job sources (USAJobs, RemoteOK, Arbeitnow, Jobicy, Reddit, GitHub, Hacker News, and similar listing APIs)",
    function: "Ingest of publicly posted job listings. We do not send resume files or account emails to these vendors.",
    region: "Various (public internet)",
  },
] as const;

export const DATA_CATEGORIES = [
  {
    category: "Account",
    examples: "Name, email, password hash (via auth provider), account identifiers",
    purpose: "Create and secure your account, communicate with you, provide the service",
    lawfulBasis: "Contract (Art. 6(1)(b) GDPR); legitimate interests in securing accounts (Art. 6(1)(f))",
    retention: "Until you delete the account, then up to 30 days in backups",
  },
  {
    category: "Reminders, ambassador and device records",
    examples: "Reminder consent and send log, unsubscribe secret, ambassador college name and referral counts, hashed browser id",
    purpose: "Send the reminders you asked for, run the ambassador programme, limit shared logins",
    lawfulBasis: "Consent for reminders (withdraw any time); legitimate interests in preventing account sharing",
    retention: "Until you delete the account; browser ids not seen for 30 days are dropped",
  },
  {
    category: "Resume content",
    examples: "Uploaded files, parsed text, skills, experience, education, portfolio links",
    purpose: "Profile, ATS scoring, job matching, cover letters, Talent Intelligence",
    lawfulBasis: "Contract; consent where you opt into optional AI features",
    retention: "Until you delete the resume/profile or the account; backups up to 30 days",
  },
  {
    category: "Application activity",
    examples: "Saved jobs, tracker stages, Interview Vault purchases, employer connection notes",
    purpose: "Provide tracker, marketplace, and hiring-signal features you use",
    lawfulBasis: "Contract",
    retention: "Until you delete the records or the account; backups up to 30 days",
  },
  {
    category: "Payment records",
    examples:
      "Plan or vault experience id, amount, currency, Razorpay order and payment ids, status, pass expiry when applicable, and vault purchase verification status. Not card numbers, UPI ids, or resume content.",
    purpose:
      "Take one-time WorkGraph Pass and Interview Vault payments, grant access, and keep accounting records. Seller payouts are handled manually by WorkGraph for now.",
    lawfulBasis: "Contract; legal obligation to keep tax and accounting records",
    retention:
      "Kept after account deletion with the user id removed, for tax and accounting. Card and UPI details are not stored.",
  },
  {
    category: "Seller payout details",
    examples:
      "Only if payouts are open and you choose to add them: legal name, PAN, and UPI ID or bank account number and IFSC. Payouts made to you: date, amount and payment reference.",
    purpose: "Pay you for Interview Vault sales and keep the tax records the law requires",
    lawfulBasis: "Consent and contract; legal obligation to keep tax and accounting records",
    retention:
      "Payout details until you remove them or delete the account. Payout records are kept after account deletion with the user id removed.",
  },
  {
    category: "Interview question bank",
    examples:
      "Interview reports you send (company, role, month, questions, result), questions you open or mark, companies you ask for, rewards, removal requests with your email, which free Countdowns you opened, and when you asked for feedback on a practice answer. The answer you type, and a job description you paste to get questions, may be sent to our AI provider and are not saved by us",
    purpose: "Publish reviewed questions without your name, give rewards, and handle complaints",
    lawfulBasis: "Consent for reports you choose to send; contract; legal obligation for complaints",
    retention:
      "Rejected reports: text removed at once, record deleted after 30 days. Approved report text: 180 days. Closed removal requests: 1 year. Published questions stay without your name.",
  },
  {
    category: "Device / analytics",
    examples: "Cookie consent choice, coarse device/browser data, security logs",
    purpose: "Operate the site, remember consent, detect abuse, measure reliability",
    lawfulBasis: "Legitimate interests; consent for non-essential cookies where required",
    retention: "Consent choice stored locally until you clear it; security logs typically 90 days",
  },
] as const;
