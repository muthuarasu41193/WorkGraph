/**
 * Database reads for the question bank. Server-only. Public lists select public columns;
 * the text of a question is read only through lib/questions/access.ts.
 * Missing tables (migration not run yet) read as "no question bank".
 */
import { cache } from "react";

import { listActiveSprints } from "@/lib/billing/sprint-store";
import { deviceAllowed } from "@/lib/growth/devices";
import { utcMonthWindow } from "@/lib/access/limits";
import { isMissingColumnError, isMissingRelationError } from "@/lib/db/missing-relation";
import { logRouteError } from "@/lib/security/log";
import { predictedSince } from "@/lib/subscription/predicted-ledger";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

import type { QuestionAccessDb, UnlockStatus } from "./access";
import { openQuestion } from "./open-source/data";
import { isFreeToRead, OPEN_BANK } from "./open-source/sources";
import type { QuestionCompany, QuestionSummary } from "./taxonomy";

const SUMMARY_COLUMNS =
  "id, company_slug, title, role, round, topic, difficulty, experience_level, drive_type, location, label, last_reported_on";
const PAGE = 1000;
const MAX_QUESTIONS = 5000;
const JOBS_SHOWN = 8;

type SummaryRow = {
  id: string;
  company_slug: string;
  title: string;
  role: string;
  round: QuestionSummary["round"];
  topic: string;
  difficulty: QuestionSummary["difficulty"];
  experience_level: QuestionSummary["experienceLevel"];
  drive_type: QuestionSummary["driveType"];
  location: string | null;
  label: QuestionSummary["label"];
  last_reported_on: string | null;
};

function toSummary(row: SummaryRow): QuestionSummary {
  return {
    id: row.id,
    companySlug: row.company_slug,
    title: row.title,
    role: row.role,
    round: row.round,
    topic: row.topic,
    difficulty: row.difficulty,
    experienceLevel: row.experience_level,
    driveType: row.drive_type,
    location: row.location,
    label: row.label,
    lastReportedOn: row.last_reported_on,
  };
}

export type QuestionBank = { companies: QuestionCompany[]; questions: QuestionSummary[] };

const EMPTY: QuestionBank = { companies: [], questions: [] };

/** Titles change rarely; reading ~1,000 rows on every page view would eat the free database's traffic. */
const BANK_TTL_MS = 5 * 60_000;
let cachedBank: { at: number; bank: QuestionBank } | null = null;

/**
 * Every published question (titles and tags only) and the companies that have at least one.
 * The open-source bank's holding row is not a company, so it is left out of that list.
 */
export const loadQuestionBank = cache(async (): Promise<QuestionBank> => {
  const admin = createSupabaseAdminClient();
  if (!admin) return EMPTY;
  if (cachedBank && Date.now() - cachedBank.at < BANK_TTL_MS) return cachedBank.bank;
  try {
    const rows: SummaryRow[] = [];
    for (let from = 0; from < MAX_QUESTIONS; from += PAGE) {
      const { data, error } = await admin
        .from("questions")
        .select(SUMMARY_COLUMNS)
        .eq("status", "published")
        .order("company_slug")
        .order("role")
        .order("created_at")
        .order("id")
        .range(from, from + PAGE - 1);
      if (error) {
        if (!isMissingRelationError(error)) logRouteError("questions/list", error);
        return EMPTY;
      }
      rows.push(...((data ?? []) as SummaryRow[]));
      if (!data || data.length < PAGE) break;
    }
    if (rows.length === 0) return EMPTY;

    const { data, error } = await admin.from("question_companies").select("slug, name, job_keys").order("name");
    if (error) {
      logRouteError("questions/companies", error);
      return EMPTY;
    }
    const used = new Set(rows.map((row) => row.company_slug));
    const companies = (data ?? [])
      .filter((row) => used.has(String(row.slug)) && row.slug !== OPEN_BANK.slug)
      .map((row) => ({ slug: String(row.slug), name: String(row.name), jobKeys: (row.job_keys ?? []) as string[] }));
    cachedBank = { at: Date.now(), bank: { companies, questions: rows.map(toSummary) } };
    return cachedBank.bank;
  } catch (error) {
    logRouteError("questions/load", error);
    return EMPTY;
  }
});

/** Pages and links for the question bank show only when there is something to show. */
export const questionBankAvailable = cache(async (): Promise<boolean> => {
  const admin = createSupabaseAdminClient();
  if (!admin) return false;
  try {
    const { data, error } = await admin.from("questions").select("id").eq("status", "published").limit(1);
    if (error) {
      if (!isMissingRelationError(error)) logRouteError("questions/available", error);
      return false;
    }
    return (data ?? []).length > 0;
  } catch (error) {
    logRouteError("questions/available", error);
    return false;
  }
});

export type CompanyJob = { id: string; title: string; location: string | null; applyUrl: string; description: string };

/** Newest open listings for a company. No listings, or no job columns yet, means an empty list. */
export async function loadCompanyJobs(jobKeys: readonly string[]): Promise<CompanyJob[]> {
  const admin = createSupabaseAdminClient();
  if (!admin || jobKeys.length === 0) return [];
  const { data, error } = await admin
    .from("jobs")
    .select("id, title, location, apply_url, description")
    .in("company_key", [...jobKeys])
    .eq("is_community", false)
    .order("posted_at", { ascending: false, nullsFirst: false })
    .limit(JOBS_SHOWN);
  if (error) {
    logRouteError("questions/company-jobs", error);
    return [];
  }
  return (data ?? [])
    .filter((row) => /^https?:\/\//i.test(String(row.apply_url ?? "")))
    .map((row) => ({
      id: String(row.id),
      title: String(row.title),
      location: row.location ? String(row.location) : null,
      applyUrl: String(row.apply_url),
      description: String(row.description ?? ""),
    }));
}

function requireAdmin() {
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("question_bank_unavailable");
  return admin;
}

export const supabaseQuestionAccessDb: QuestionAccessDb = {
  deviceAllowed: (userId) => deviceAllowed(userId),
  predictedUsed: (userId) => predictedSince(userId, utcMonthWindow(new Date()).since),
  async revokeFreeUnlock(userId, questionId) {
    const { data, error } = await requireAdmin()
      .from("question_unlocks")
      .delete()
      .eq("user_id", userId)
      .eq("question_id", questionId)
      .eq("source", "free")
      .select("question_id");
    // Before the contribute migration there is no source column; leave the unlock.
    if (error) {
      if (isMissingColumnError(error)) return false;
      throw error;
    }
    return (data ?? []).length > 0;
  },
  isFree: (questionId) => {
    const meta = openQuestion(questionId);
    return meta !== null && isFreeToRead(meta);
  },

  async hasUnlock(userId, questionId) {
    const { data, error } = await requireAdmin()
      .from("question_unlocks")
      .select("question_id")
      .eq("user_id", userId)
      .eq("question_id", questionId)
      .maybeSingle();
    if (error) throw error;
    return Boolean(data);
  },

  async bonusBalance(userId) {
    const admin = requireAdmin();
    const [rewards, used] = await Promise.all([
      admin.from("question_rewards").select("amount").eq("user_id", userId).eq("kind", "unlocks").limit(1000),
      admin
        .from("question_unlocks")
        .select("question_id", { count: "exact" })
        .eq("user_id", userId)
        .eq("source", "bonus")
        .limit(1),
    ]);
    // Before the contribute migration there is nothing to earn.
    const error = rewards.error ?? used.error;
    if (error) {
      if (isMissingRelationError(error) || isMissingColumnError(error)) return 0;
      throw error;
    }
    const earned = (rewards.data ?? []).reduce((total, row) => total + Number(row.amount), 0);
    return Math.max(0, earned - (used.count ?? 0));
  },

  async sprintCovers(userId, questionId) {
    // A failed read here leaves the free allowance working.
    try {
      const sprints = await listActiveSprints(userId);
      if (sprints.length === 0) return false;
      const { data, error } = await requireAdmin()
        .from("questions")
        .select("company_slug")
        .eq("id", questionId)
        .maybeSingle();
      if (error) throw error;
      return sprints.some((sprint) => sprint.companySlug === data?.company_slug);
    } catch (error) {
      logRouteError("questions/sprint", error);
      return false;
    }
  },

  async unlock(userId, questionId, limit) {
    const { data, error } = await requireAdmin().rpc("unlock_question", {
      p_user: userId,
      p_question: questionId,
      p_limit: limit,
    });
    if (error) throw error;
    const result = data as { status: UnlockStatus; used: number };
    return { status: result.status, used: result.used };
  },

  async readContent(questionId) {
    const { data, error } = await requireAdmin()
      .from("question_content")
      .select("body, checklist, questions!inner(status)")
      .eq("question_id", questionId)
      .eq("questions.status", "published")
      .maybeSingle();
    if (error) throw error;
    return data ? { body: String(data.body), checklist: (data.checklist ?? []) as string[] } : null;
  },
};
