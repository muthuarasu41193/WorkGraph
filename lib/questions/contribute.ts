/** Contributing to the question bank: shared vocabulary and limits. Client-safe. */

export const MAX_LINES = 15;
export const LINE_MAX = 600;
export const PENDING_CAP = 3;
export const DAILY_SUBMISSION_CAP = 5;
export const REWARDED_PER_MONTH = 3;
export const DAILY_SIGHTING_CAP = 20;
export const DAILY_COMPANY_REQUEST_CAP = 10;
export const DAILY_TAKEDOWN_CAP = 5;
/** Reports older than this are not accepted. */
export const MONTHS_BACK = 24;

export const RESULTS = ["offer", "no_offer", "waiting", "withdrew"] as const;
export type DebriefResult = (typeof RESULTS)[number];
export const RESULT_NAMES: Record<DebriefResult, string> = {
  offer: "Got an offer",
  no_offer: "No offer",
  waiting: "Still waiting",
  withdrew: "I withdrew",
};

export const TOPIC_CHOICES = [
  "Data structures",
  "Algorithms",
  "SQL",
  "Object-oriented design",
  "Operating systems",
  "Networking",
  "System design",
  "Projects",
  "Behavioural",
  "Puzzles",
] as const;

export const TAKEDOWN_REASONS = ["confidential", "personal_data", "copyright", "wrong", "other"] as const;
export type TakedownReason = (typeof TAKEDOWN_REASONS)[number];
export const TAKEDOWN_REASON_NAMES: Record<TakedownReason, string> = {
  confidential: "It discloses confidential information",
  personal_data: "It contains personal information",
  copyright: "It copies material I own",
  wrong: "It is wrong or misleading",
  other: "Something else",
};

export const RISK_NAMES: Record<string, string> = {
  contact_details: "Contact details were removed",
  person_name: "A person's name was removed",
  code_name: "An internal code name was removed",
  confidential: "May be confidential or under an NDA",
  online_test: "May be online test or take-home content",
  abusive: "Abusive or defamatory wording",
  ai_unavailable: "Not tidied by AI: check names by hand",
};

/**
 * Not reviewed by a lawyer. Change the version whenever the text changes.
 * The Terms page (#contributions) says the same things at more length.
 */
export const DEBRIEF_ATTESTATION_VERSION = "debrief-2026-12-21";
export const DEBRIEF_ATTESTATION = [
  "I am 18 or older, I attended this interview myself and I wrote this in my own words.",
  "I did not agree to keep this interview confidential (for example in an NDA).",
  "It contains no online test text, take-home files, internal documents, screenshots or other people's personal details.",
  "I give WorkGraph a free, worldwide, lasting licence to edit, publish and sell access to it without my name.",
  "I accept the Terms, including that I am responsible if these statements are not true.",
] as const;
