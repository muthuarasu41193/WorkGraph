/** Service-role reads and writes for the question admin pages. Server-only. */
import { OPEN_BANK } from "./open-source/sources";
import { supabaseAdminStore } from "@/lib/admin/store-supabase";
import { isMissingRelationError } from "@/lib/db/missing-relation";
import { logRouteError } from "@/lib/security/log";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

import type { QuestionAdminStore } from "./admin";

function client() {
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("question_bank_unavailable");
  return admin;
}

function failure(scope: string, error: unknown): { kind: "missing" } | { kind: "error" } {
  if (isMissingRelationError(error)) return { kind: "missing" };
  logRouteError(`admin/questions/${scope}`, error);
  return { kind: "error" };
}

export const questionAdminStore: QuestionAdminStore = {
  insertAudit: (entry) => supabaseAdminStore.insertAudit(entry),

  async saveQuestion(input, now) {
    const row = {
      company_slug: input.companySlug,
      title: input.title,
      role: input.role,
      round: input.round,
      topic: input.topic,
      difficulty: input.difficulty,
      experience_level: input.experienceLevel,
      drive_type: input.driveType,
      location: input.location,
      label: input.label,
      last_reported_on: input.lastReportedOn,
      updated_at: now.toISOString(),
    };
    const db = client();
    let id = input.id;
    if (id) {
      // Hidden while the text changes, so a half-saved edit is never shown.
      // A review covers the text that was read, so an edit clears it.
      const { data, error } = await db
        .from("questions")
        .update({ ...row, status: "draft", reviewed_at: null, reviewed_by: null })
        .eq("id", id)
        .select("id");
      if (error) return failure("update", error);
      if (!data?.length) return { kind: "error" };
    } else {
      const { data, error } = await db.from("questions").insert({ ...row, status: "draft" }).select("id").single();
      if (error) return failure("insert", error);
      id = String(data.id);
    }
    const content = await db
      .from("question_content")
      .upsert({ question_id: id, body: input.body, checklist: input.checklist, updated_at: now.toISOString() });
    if (content.error) {
      // A new question with no text would block the retry on the unique title.
      if (!input.id) await db.from("questions").delete().eq("id", id);
      return failure("content", content.error);
    }
    if (input.status === "published") {
      const { error } = await db.from("questions").update({ status: "published" }).eq("id", id);
      if (error) return failure("publish", error);
    }
    return { kind: "ok", value: { id } };
  },

  async setReviewed(id, reviewerId, now) {
    const { data, error } = await client()
      .from("questions")
      .update({ reviewed_by: reviewerId, reviewed_at: reviewerId ? now.toISOString() : null })
      .eq("id", id)
      .select("id");
    if (error) return failure("review", error);
    return { kind: "ok", value: Boolean(data?.length) };
  },

  async saveCompany(input) {
    const { error } = await client()
      .from("question_companies")
      // Blank job names keep the saved ones.
      .upsert({ slug: input.slug, name: input.name, ...(input.jobKeys.length ? { job_keys: input.jobKeys } : {}) });
    return error ? failure("company", error) : { kind: "ok", value: null };
  },
};

export type AdminQuestionRow = {
  id: string;
  company_slug: string;
  title: string;
  role: string;
  round: string;
  topic: string;
  difficulty: string;
  experience_level: string;
  drive_type: string;
  location: string | null;
  label: string;
  status: string;
  origin: string;
  last_reported_on: string | null;
  reviewed_at: string | null;
};

export const ADMIN_PAGE_SIZE = 50;

export type AdminList =
  | { kind: "ok"; rows: AdminQuestionRow[]; total: number }
  | { kind: "missing" }
  | { kind: "error" };

export async function listAdminQuestions(options: { unreviewedOnly: boolean; page: number }): Promise<AdminList> {
  const from = (options.page - 1) * ADMIN_PAGE_SIZE;
  let query = client()
    .from("questions")
    .select("*", { count: "exact" })
    .order("company_slug")
    .order("role")
    .order("created_at")
    .order("id")
    .range(from, from + ADMIN_PAGE_SIZE - 1);
  // Imports publish unreviewed by design and would bury what staff need to check.
  if (options.unreviewedOnly) query = query.is("reviewed_at", null).neq("company_slug", OPEN_BANK.slug);
  const { data, error, count } = await query;
  if (error) return failure("list", error);
  return { kind: "ok", rows: (data ?? []) as AdminQuestionRow[], total: count ?? 0 };
}

export async function listAdminCompanies(): Promise<{ slug: string; name: string; job_keys: string[] }[]> {
  const { data, error } = await client().from("question_companies").select("slug, name, job_keys").order("name");
  if (error) {
    failure("companies", error);
    return [];
  }
  return (data ?? []) as { slug: string; name: string; job_keys: string[] }[];
}

export async function readAdminQuestion(id: string) {
  const db = client();
  const [question, content] = await Promise.all([
    db.from("questions").select("*").eq("id", id).maybeSingle(),
    db.from("question_content").select("body, checklist").eq("question_id", id).maybeSingle(),
  ]);
  if (question.error) failure("read", question.error);
  if (!question.data) return null;
  return {
    question: question.data as AdminQuestionRow,
    body: String(content.data?.body ?? ""),
    checklist: (content.data?.checklist ?? []) as string[],
  };
}
