import { isVaultPaymentStatus, type VaultPaymentStatus } from "@/lib/security/vault-entitlement";
import type { VaultEvidenceLabelPublic } from "@/lib/vault-evidence-labels";
import { vaultFreshnessDisplay } from "@/lib/vault/freshness";
import type { AppliedVia, GuideFacts, InterviewMode } from "@/lib/vault/required-fields";
import { QUESTION_FIELDS, readRoundExtras, type VaultQuestion } from "@/lib/vault/rounds";

export const VAULT_DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type VaultDifficulty = (typeof VAULT_DIFFICULTIES)[number];

/** Self-reported interview outcomes. Existing values kept for data compatibility. */
export const VAULT_RESULTS = [
  "offer",
  "rejected",
  "ongoing",
  "withdrawn",
  "no_outcome",
  "prefer_not_to_say",
] as const;
export type VaultResult = (typeof VAULT_RESULTS)[number];

export const VAULT_STATUSES = ["draft", "published", "archived"] as const;
export type VaultExperienceStatus = (typeof VAULT_STATUSES)[number];

export type VaultRound = {
  name: string;
  description: string;
  duration?: string;
  /** Guide studio template fields. Plain text. */
  when?: string;
  asked?: string;
  answered?: string;
  mistakes?: string;
  /** e.g. "Video call" or "Take-home". */
  format?: string;
  difficulty?: VaultDifficulty;
  topics?: string[];
  skills?: string[];
  /** How to prepare for this round, in the contributor's words. */
  advice?: string;
  tips?: string;
  questions?: VaultQuestion[];
};

export type VaultExperience = {
  id: string;
  seller_id: string;
  company: string;
  role: string;
  level: string | null;
  /** Primary interview round label for filtering (e.g. "System design"). */
  interview_round: string | null;
  /** Structured skills tagged on the guide. */
  skills: string[];
  difficulty: VaultDifficulty | null;
  rounds: number | null;
  result: VaultResult | null;
  interview_date: string | null;
  rounds_data: VaultRound[];
  questions_html: string;
  tips_html: string;
  price_inr: number;
  status: VaultExperienceStatus;
  draft_step: number;
  view_count: number;
  sales_count: number;
  avg_rating: number | null;
  created_at: string;
  updated_at: string;
  published_at: string | null;
  /** When the contributor last confirmed the guide is still accurate. */
  content_confirmed_at: string | null;
  attestation_accepted_at: string | null;
  attestation_version: string | null;
  /** Set when moderation removes the guide from Vault browse + prep-pack matches. */
  removed_at: string | null;
};

export type VaultExperienceListItem = Pick<
  VaultExperience,
  | "id"
  | "seller_id"
  | "company"
  | "role"
  | "level"
  | "interview_round"
  | "skills"
  | "difficulty"
  | "rounds"
  | "result"
  | "interview_date"
  | "price_inr"
  | "view_count"
  | "sales_count"
  | "avg_rating"
  | "published_at"
  | "updated_at"
  | "content_confirmed_at"
> & {
  preview: string;
  questions_html: string;
  tips_html: string;
  rounds_data: VaultRound[];
  /** Server-derived evidence labels only. Never includes verification row fields. */
  evidence_labels: VaultEvidenceLabelPublic[];
  stale: boolean;
  last_confirmed_label: string;
  stale_label: string | null;
  /** Absent until the guide facts columns exist. */
  facts?: GuideFacts;
};

export type VaultExperienceInsert = {
  company?: string;
  role?: string;
  level?: string | null;
  interview_round?: string | null;
  skills?: string[];
  difficulty?: VaultDifficulty | null;
  rounds?: number | null;
  result?: VaultResult | null;
  interview_date?: string | null;
  rounds_data?: VaultRound[];
  questions_html?: string;
  tips_html?: string;
  price_inr?: number;
  status?: VaultExperienceStatus;
  draft_step?: number;
  attestation_accepted?: boolean;
  attestation_version?: string | null;
  /** Guide facts. Saved once their columns exist. */
  experience_years?: number | null;
  interview_mode?: InterviewMode | null;
  city?: string;
  applied_via?: AppliedVia | null;
  process_weeks?: number | null;
  /** Guide studio. Saved once the studio columns exist. */
  guide_type?: "single_round" | "full_guide";
  preview_summary?: string;
};

export type VaultReview = {
  id: string;
  experience_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  updated_at: string | null;
  verified_purchaser: true;
  is_own: boolean;
  hidden: boolean;
};

export type VaultPurchase = {
  id: string;
  experience_id: string;
  buyer_id: string;
  amount_inr: number;
  payment_status: VaultPaymentStatus;
  payment_provider: string | null;
  payment_reference: string | null;
  created_at: string;
};

export type VaultDashboardStats = {
  /** Gross INR from verified purchases only. */
  total_earnings_inr: number;
  platform_fee_rate: number;
  platform_fee_inr: number;
  net_earnings_inr: number;
  /** USD display amounts (planning FX from lib/currency). */
  fee_rate_percent_label: string;
  fee_policy_note: string;
  total_views: number;
  total_sales: number;
  experiences: Array<
    VaultExperienceListItem & {
      earnings_inr: number;
      /** Published and not removed, so its link works for anyone. */
      live: boolean;
      /** Was on sale and the seller took it down. Buyers keep it. */
      hidden: boolean;
    }
  >;
  sales_by_day: Array<{ date: string; sales: number; earnings_inr: number }>;
};

export const VAULT_DIFFICULTY_LABELS: Record<VaultDifficulty, string> = {
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
};

export const VAULT_RESULT_LABELS: Record<VaultResult, string> = {
  offer: "Offer (self-reported)",
  rejected: "Rejected (self-reported)",
  ongoing: "Ongoing (self-reported)",
  withdrawn: "Withdrew (self-reported)",
  no_outcome: "No outcome (self-reported)",
  prefer_not_to_say: "Prefer not to say",
};

export const VAULT_SELL_STEPS = [
  { id: 0, label: "Company" },
  { id: 1, label: "Role" },
  { id: 2, label: "Rounds" },
  { id: 3, label: "Questions" },
  { id: 4, label: "Prep plan" },
  { id: 5, label: "Preview and price" },
] as const;

export function isVaultDifficulty(value: string): value is VaultDifficulty {
  return (VAULT_DIFFICULTIES as readonly string[]).includes(value);
}

export function isVaultResult(value: string): value is VaultResult {
  return (VAULT_RESULTS as readonly string[]).includes(value);
}

export function isVaultStatus(value: string): value is VaultExperienceStatus {
  return (VAULT_STATUSES as readonly string[]).includes(value);
}

export function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

/** Round details are plain text typed into form fields, not markup. */
function escapeText(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function plainBlock(value: string): string {
  return `<p>${escapeText(value).replace(/\r?\n/g, "<br>")}</p>`;
}

export function buildFullContent(experience: Pick<VaultExperience, "rounds_data" | "questions_html" | "tips_html">): string {
  const parts: string[] = [];

  if (experience.rounds_data.length > 0) {
    parts.push("<h2>Interview Rounds</h2>");
    for (const round of experience.rounds_data) {
      parts.push(`<h3>${escapeText(String(round.name ?? ""))}</h3>`);
      if (round.when) parts.push(`<p><em>When: ${escapeText(String(round.when))}</em></p>`);
      if (round.duration) parts.push(`<p><em>Duration: ${escapeText(String(round.duration))}</em></p>`);
      if (round.format) parts.push(`<p><em>Format: ${escapeText(round.format)}</em></p>`);
      if (round.topics?.length) parts.push(`<p><em>Topics: ${escapeText(round.topics.join(", "))}</em></p>`);
      if (round.skills?.length) parts.push(`<p><em>Skills: ${escapeText(round.skills.join(", "))}</em></p>`);
      // Older descriptions hold editor HTML; sanitizeGuideHtml cleans it before display.
      if (round.description) {
        const description = String(round.description);
        const isHtml = /^\s*<(p|h\d|ul|ol|blockquote|pre)\b/i.test(description);
        parts.push(isHtml ? description : plainBlock(description));
      }
      for (const [label, value] of [
        ["What was asked", round.asked],
        ["How I answered", round.answered],
        ["Mistakes", round.mistakes],
      ]) {
        if (value) parts.push(`<h4>${label}</h4>`, plainBlock(String(value)));
      }
      for (const question of round.questions ?? []) {
        parts.push(`<h4>${escapeText(question.question)}</h4>`);
        for (const { key, label } of QUESTION_FIELDS) {
          const value = question[key];
          if (value) parts.push(`<p><strong>${label}</strong></p>`, plainBlock(value));
        }
      }
      for (const [label, value] of [
        ["Preparation advice", round.advice],
        ["Tips", round.tips],
      ]) {
        if (value) parts.push(`<h4>${label}</h4>`, plainBlock(value));
      }
    }
  }

  if (experience.questions_html.trim()) {
    parts.push("<h2>Questions Asked</h2>");
    parts.push(experience.questions_html);
  }

  if (experience.tips_html.trim()) {
    parts.push("<h2>Tips & Preparation</h2>");
    parts.push(experience.tips_html);
  }

  return parts.join("\n");
}

const PREVIEW_SHARE = 0.2;
const PREVIEW_MAX_CHARS = 300;

/** Far more than a preview needs; stripHtml is slow on very long hostile text. */
const PREVIEW_SOURCE_MAX = 20_000;

/** The free taste of a guide, shown to everyone: a fifth of its text, never more than the cap. */
export function buildPreviewContent(fullHtml: string): string {
  const plain = stripHtml(fullHtml.slice(0, PREVIEW_SOURCE_MAX));
  const cut = Math.min(PREVIEW_MAX_CHARS, Math.floor(plain.length * PREVIEW_SHARE));
  return cut > 0 ? `${plain.slice(0, cut)}…` : "";
}

function mapSkills(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => String(item).trim())
    .filter(Boolean)
    .slice(0, 40);
}

/** A seller can write this column directly, so a bad value must not break the page for everyone. */
function mapRounds(value: unknown): VaultRound[] {
  if (!Array.isArray(value)) return [];
  const rounds = value.filter((round): round is Record<string, unknown> => Boolean(round) && typeof round === "object");
  const extras = readRoundExtras(rounds);
  return rounds.map((round, index) => ({
    ...(Object.fromEntries(
      // Every key of the first template is set, so the shape is complete.
      ["name", "description", "duration", "when", "asked", "answered", "mistakes"].map((key) => [
        key,
        typeof round[key] === "string" ? round[key] : "",
      ]),
    ) as unknown as VaultRound),
    ...extras[index],
  }));
}

export function mapVaultExperienceRow(row: Record<string, unknown>): VaultExperience {
  return {
    id: String(row.id),
    seller_id: String(row.seller_id),
    company: String(row.company ?? ""),
    role: String(row.role ?? ""),
    level: row.level != null ? String(row.level) : null,
    interview_round: row.interview_round != null ? String(row.interview_round) : null,
    skills: mapSkills(row.skills),
    difficulty: row.difficulty != null && isVaultDifficulty(String(row.difficulty)) ? (row.difficulty as VaultDifficulty) : null,
    rounds: typeof row.rounds === "number" ? row.rounds : row.rounds != null ? Number(row.rounds) : null,
    result: row.result != null && isVaultResult(String(row.result)) ? (row.result as VaultResult) : null,
    interview_date: row.interview_date != null ? String(row.interview_date) : null,
    rounds_data: mapRounds(row.rounds_data),
    questions_html: String(row.questions_html ?? ""),
    tips_html: String(row.tips_html ?? ""),
    price_inr: Number(row.price_inr ?? 0),
    status: isVaultStatus(String(row.status)) ? (row.status as VaultExperienceStatus) : "draft",
    draft_step: Number(row.draft_step ?? 0),
    view_count: Number(row.view_count ?? 0),
    sales_count: Number(row.sales_count ?? 0),
    avg_rating: row.avg_rating != null ? Number(row.avg_rating) : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    published_at: row.published_at != null ? String(row.published_at) : null,
    content_confirmed_at: row.content_confirmed_at != null ? String(row.content_confirmed_at) : null,
    attestation_accepted_at: row.attestation_accepted_at != null ? String(row.attestation_accepted_at) : null,
    attestation_version: row.attestation_version != null ? String(row.attestation_version) : null,
    removed_at: row.removed_at != null ? String(row.removed_at) : null,
  };
}

export function mapVaultReviewRow(
  row: Record<string, unknown>,
  options?: { isOwn?: boolean },
): VaultReview {
  const hidden = row.hidden_at != null;
  return {
    id: String(row.id),
    experience_id: String(row.experience_id),
    rating: Number(row.rating),
    comment: row.comment != null ? String(row.comment) : null,
    created_at: String(row.created_at),
    updated_at: row.updated_at != null ? String(row.updated_at) : null,
    verified_purchaser: true,
    is_own: Boolean(options?.isOwn),
    hidden,
  };
}

export type VaultListFilters = {
  q?: string;
  company?: string;
  role?: string;
  interview_round?: string;
  difficulty?: VaultDifficulty;
  rounds?: number;
  result?: VaultResult;
  date_from?: string;
  date_to?: string;
  /** Experience band of the contributor, see lib/vault/browse.ts. */
  experience?: "0" | "1-2" | "3-5" | "6-9" | "10+";
  city?: string;
  price?: "free" | "paid";
  sort?: "relevance" | "freshness" | "newest";
};

/** The automatic preview for guides with no free summary. Never the answers or mistakes. */
export function buildAutoPreview(experience: Pick<VaultExperience, "rounds_data" | "questions_html" | "tips_html">): string {
  return buildPreviewContent(
    buildFullContent({
      ...experience,
      // Only the fields the preview showed before questions existed.
      rounds_data: experience.rounds_data.map(({ name, description, duration, when, asked }) => ({
        name,
        description,
        duration,
        when,
        asked,
      })),
    }),
  );
}

/** The seller's account id for the seller themselves, blank for everyone else. */
export function sellerIdFor(viewerId: string | null | undefined, sellerId: string): string {
  return viewerId && viewerId === sellerId ? sellerId : "";
}

export function redactVaultExperience(experience: VaultExperience): VaultExperience {
  return {
    ...experience,
    questions_html: "",
    tips_html: "",
    rounds_data: [],
  };
}

export function publicVaultListItem(
  experience: VaultExperience,
  evidenceLabels: VaultEvidenceLabelPublic[] = [],
): VaultExperienceListItem {
  const preview = buildAutoPreview(experience);
  const freshness = vaultFreshnessDisplay({
    updatedAt: experience.updated_at,
    contentConfirmedAt: experience.content_confirmed_at ?? experience.published_at,
  });
  return {
    id: experience.id,
    seller_id: experience.seller_id,
    company: experience.company,
    role: experience.role,
    level: experience.level,
    interview_round: experience.interview_round,
    skills: experience.skills,
    difficulty: experience.difficulty,
    rounds: experience.rounds,
    result: experience.result,
    interview_date: experience.interview_date,
    price_inr: experience.price_inr,
    view_count: experience.view_count,
    sales_count: experience.sales_count,
    avg_rating: experience.avg_rating,
    published_at: experience.published_at,
    updated_at: experience.updated_at,
    content_confirmed_at: experience.content_confirmed_at,
    preview,
    questions_html: "",
    tips_html: "",
    rounds_data: [],
    evidence_labels: evidenceLabels.map((label) => ({ id: label.id, text: label.text })),
    stale: freshness.stale,
    last_confirmed_label: freshness.lastConfirmedLabel ?? "Confirmation date not available",
    stale_label: freshness.staleLabel,
  };
}

export function parseVaultPaymentStatus(value: unknown): VaultPaymentStatus {
  if (typeof value === "string" && isVaultPaymentStatus(value)) return value;
  return "pending";
}

export const VAULT_LIST_SELECT =
  "id,company,role,level,interview_round,skills,difficulty,rounds,result,interview_date,price_inr,view_count,sales_count,avg_rating,published_at,updated_at,content_confirmed_at,removed_at";
