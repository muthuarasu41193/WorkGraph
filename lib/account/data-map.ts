/**
 * Account-owned tables verified against supabase/migrations.
 *
 * jobs and testimonials are not listed: neither has a user, owner, seller,
 * buyer, seeker, or employer column, and neither references auth.users.
 * workgraph_embeddings is user-scoped only when owner_user_id is set.
 * Null-owner rows are catalog vectors and are not part of an account.
 *
 * The coverage test parses the SQL. A new table with an owner column fails
 * that test until it is added here.
 */

export type DeleteStrategy = "delete" | "anonymise" | "keep-for-legal";

export type AccountTable = {
  table: string;
  /** Column that identifies this account. Every query must filter on it. */
  ownerColumn: string;
  export: boolean;
  /** Columns left out of the download: staff notes about a review, or bank and tax numbers. */
  staffColumns?: readonly string[];
  deleteStrategy: DeleteStrategy;
  /** Short label for Settings and the privacy policy. */
  label: string;
};

/**
 * Order is the delete order. Unlink steps (anonymise / keep-for-legal) run
 * before row deletes. Storage is removed before any of these. The auth user
 * is deleted last so a failed step can be retried while the session still exists.
 *
 * Vault guides and hiring signals reference auth.users with ON DELETE CASCADE,
 * and purchases, reviews, and connections cascade from those rows. Deleting a
 * published guide also removes purchase rows that point at it. Deleting a
 * hiring signal also removes connections other people sent to it.
 */
export const ACCOUNT_TABLES: readonly AccountTable[] = [
  {
    table: "hidden_job_analytics",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "anonymise",
    label: "Hidden-job view, click, and save events (the link to your account is removed; the event row stays)",
  },
  {
    table: "consent_log",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "anonymise",
    label: "Consent audit rows (your user id is removed; the audit row stays)",
  },
  {
    table: "product_events",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "anonymise",
    label: "Product funnel events (the link to your account is removed; the event row stays)",
  },
  {
    table: "payments",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "keep-for-legal",
    label: "WorkGraph Pass payment records (kept with your user id removed, for tax and accounting)",
  },
  {
    table: "vault_seller_payout_details",
    ownerColumn: "seller_id",
    export: true,
    staffColumns: ["pan", "account_number"],
    deleteStrategy: "delete",
    label: "Interview Vault payout details: legal name and UPI ID or bank code (PAN and account number are left out of the download)",
  },
  {
    table: "vault_seller_profiles",
    ownerColumn: "seller_id",
    export: true,
    deleteStrategy: "delete",
    label: "Interview Vault seller page: the display name you chose and whether the page is shown",
  },
  {
    table: "vault_payout_sales",
    ownerColumn: "seller_id",
    export: true,
    deleteStrategy: "keep-for-legal",
    label: "Interview Vault sales you were paid for (kept with your user id removed, for tax and accounting)",
  },
  {
    table: "vault_payouts",
    ownerColumn: "seller_id",
    export: true,
    staffColumns: ["recorded_by"],
    deleteStrategy: "keep-for-legal",
    label: "Interview Vault payouts made to you (kept with your user id removed, for tax and accounting)",
  },
  {
    table: "vault_seller_agreements",
    ownerColumn: "seller_id",
    export: true,
    deleteStrategy: "keep-for-legal",
    label: "Seller terms you accepted (kept with your user id removed; your email and the date stay, for legal claims)",
  },
  {
    table: "resume_intelligence_feedback",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Feedback you left on Talent Intelligence reports",
  },
  {
    table: "resume_intelligence_reports",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Talent Intelligence reports, including stored scores and job-description text",
  },
  {
    table: "resume_versions",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Saved resume versions and their parsed snapshots",
  },
  {
    table: "cover_letters",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Cover letters",
  },
  {
    table: "applications",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Job applications, notes, and contacts",
  },
  {
    table: "job_tracker_entries",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Application status counts",
  },
  {
    table: "hidden_job_saves",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Saved hidden jobs",
  },
  {
    table: "feature_usage",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Records of cover letter, tailoring, resume match report, Talent Intelligence, and ATS use",
  },
  {
    table: "ai_usage",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Counts of AI requests and their estimated cost (no prompts, resumes or answers are stored)",
  },
  {
    table: "staff_roles",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Your staff role, if you have one (the last founder cannot be deleted until another founder exists)",
  },
  {
    table: "account_status",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Whether your account is active or suspended",
  },
  {
    table: "access_grants",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Access that WorkGraph staff granted or blocked on your account",
  },
  {
    table: "admin_notes",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Internal notes that WorkGraph staff wrote about your account",
  },
  {
    table: "job_alerts",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Saved job search alerts, including the search query and frequency",
  },
  {
    table: "prep_packs",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Saved interview prep packs (skills, matched guides, and checklist; no raw job description)",
  },
  {
    table: "signal_connections",
    ownerColumn: "seeker_id",
    export: true,
    deleteStrategy: "delete",
    label: "Connections you sent to hiring signals, including the snapshot you submitted",
  },
  {
    table: "contributor_company_email_challenges",
    ownerColumn: "contributor_id",
    export: true,
    deleteStrategy: "delete",
    label:
      "Pending work-email confirmation challenges (hashed email and code digests only; never plaintext email or code)",
  },
  {
    table: "contributor_verification_audit",
    ownerColumn: "contributor_id",
    export: true,
    deleteStrategy: "delete",
    label: "Interview Vault evidence-label audit events (action and outcome only; no evidence contents)",
  },
  {
    table: "contributor_verifications",
    ownerColumn: "contributor_id",
    export: true,
    deleteStrategy: "delete",
    label: "Interview Vault evidence-label records (status, method, and dates only; no evidence contents)",
  },
  {
    table: "vault_review_reports",
    ownerColumn: "reporter_id",
    export: true,
    deleteStrategy: "delete",
    label: "Interview Vault review reports you submitted",
  },
  {
    table: "vault_guide_reports",
    ownerColumn: "reporter_id",
    export: true,
    deleteStrategy: "delete",
    label: "Interview Vault guide reports you submitted",
  },
  {
    table: "vault_refund_requests",
    ownerColumn: "buyer_id",
    export: true,
    deleteStrategy: "delete",
    label: "Interview Vault refund requests you submitted (status and reason only; no payment secrets)",
  },
  {
    table: "vault_guide_resources",
    ownerColumn: "seller_id",
    export: true,
    deleteStrategy: "delete",
    label: "Links to videos and files you added to your Interview Vault guides",
  },
  {
    table: "vault_guide_bookmarks",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Interview Vault guides you bookmarked",
  },
  {
    table: "vault_prep_items",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Your My preparation marks: bookmarks, done and revise, private notes, and when you last opened a question",
  },
  {
    table: "vault_ai_uses",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "When you used Interview Vault AI practice, and whether you found the reply useful",
  },
  {
    table: "vault_mock_sessions",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Mock interviews you started: the choices you made and which questions were asked",
  },
  {
    table: "vault_ai_results",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Points covered and missed in your practice answers (the answers themselves are not saved)",
  },
  {
    table: "vault_guide_helpful",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Interview Vault guides you marked as helpful",
  },
  {
    table: "vault_reviews",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Interview Vault reviews you wrote",
  },
  {
    table: "vault_purchases",
    ownerColumn: "buyer_id",
    export: true,
    deleteStrategy: "delete",
    label: "Interview Vault purchases you made",
  },
  {
    table: "vault_experiences",
    ownerColumn: "seller_id",
    export: true,
    deleteStrategy: "delete",
    label: "Interview Vault guides you published",
  },
  {
    table: "hiring_signals",
    ownerColumn: "employer_id",
    export: true,
    deleteStrategy: "delete",
    label: "Hiring signals you posted",
  },
  {
    table: "employer_profiles",
    ownerColumn: "id",
    export: true,
    deleteStrategy: "delete",
    label: "Employer profile",
  },
  {
    table: "workgraph_embeddings",
    ownerColumn: "owner_user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Embeddings created from your profile or resume (catalog rows with no owner are not included)",
  },
  {
    table: "job_preferences",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Job preferences (target roles, locations, work type, experience level, and minimum pay)",
  },
  {
    table: "match_reports",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Resume match reports, including scores and the ids of the resume lines they cite",
  },
  {
    table: "resume_documents",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Resume documents you edited in Resume Studio, including target job text",
  },
  {
    table: "workspace_notes",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Your notes and to-dos",
  },
  {
    table: "question_unlocks",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Interview questions you opened, with the date",
  },
  {
    table: "countdowns",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Interview countdowns you opened on the free plan (employer and role)",
  },
  {
    table: "practice_attempts",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "When you asked for feedback on a practice answer (the answer itself is not saved)",
  },
  {
    table: "reminder_prefs",
    ownerColumn: "user_id",
    export: true,
    staffColumns: ["unsubscribe_token"],
    deleteStrategy: "delete",
    label: "Whether you asked for interview reminder emails, and when",
  },
  {
    table: "reminder_sends",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Which interview reminder emails were sent to you",
  },
  {
    table: "ambassadors",
    ownerColumn: "user_id",
    export: true,
    staffColumns: ["decided_by"],
    deleteStrategy: "delete",
    label: "Your campus ambassador application: college name, link code and status",
  },
  {
    table: "ambassador_referrals",
    ownerColumn: "referred_user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Which campus ambassador's link you signed up through, if any",
  },
  {
    table: "user_devices",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "A one-way code for each browser used on your account lately (the device limit)",
  },
  {
    table: "question_rewards",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Rewards you earned for interview reports",
  },
  {
    table: "question_submissions",
    ownerColumn: "user_id",
    export: true,
    staffColumns: ["review_note", "reviewed_by"],
    deleteStrategy: "delete",
    label: "Interview reports you sent for review (a question already published from one stays, without your name)",
  },
  {
    table: "question_sightings",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Questions you marked as asked in your interview too",
  },
  {
    table: "question_company_requests",
    ownerColumn: "user_id",
    export: true,
    deleteStrategy: "delete",
    label: "Companies you asked us to cover",
  },
  {
    table: "takedown_requests",
    ownerColumn: "user_id",
    export: true,
    staffColumns: ["resolution_note", "resolved_by"],
    deleteStrategy: "keep-for-legal",
    label: "Removal requests you filed (kept with your user id removed, as a record of the complaint)",
  },
  {
    table: "profiles",
    ownerColumn: "id",
    export: true,
    deleteStrategy: "delete",
    label: "Profile, including your name, email, phone, resume text, and resume file details",
  },
] as const;

export const ACCOUNT_STORAGE_BUCKETS = ["resumes", "avatars"] as const;

export type AccountStorageBucket = (typeof ACCOUNT_STORAGE_BUCKETS)[number];

export const TABLES_WITHOUT_ACCOUNT_OWNER = ["jobs", "testimonials"] as const;

export function accountTable(table: string): AccountTable | undefined {
  return ACCOUNT_TABLES.find((entry) => entry.table === table);
}

export function isAccountStorageBucket(bucket: string): bucket is AccountStorageBucket {
  return (ACCOUNT_STORAGE_BUCKETS as readonly string[]).includes(bucket);
}
