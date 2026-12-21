/** Service-role reads and writes for the contribution review queue. Server-only. */
import { supabaseAdminStore } from "@/lib/admin/store-supabase";
import { isMissingRelationError } from "@/lib/db/missing-relation";
import { logRouteError } from "@/lib/security/log";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

import { supabaseRpc } from "./contribute-store";
import type { ReviewStore } from "./review";
import type { TidiedItem } from "./tidy";

export const reviewStore: ReviewStore = {
  insertAudit: (entry) => supabaseAdminStore.insertAudit(entry),
  rpc: supabaseRpc,

  async closeTakedown(input, reviewerId, now) {
    const admin = createSupabaseAdminClient();
    if (!admin) return "error";
    const found = await admin
      .from("takedown_requests")
      .select("question_id")
      .eq("id", input.id)
      .eq("status", "open")
      .maybeSingle();
    if (found.error) return isMissingRelationError(found.error) ? "missing" : "error";
    if (!found.data) return "not_found";
    // Hide first: a failure here leaves the request open to be tried again.
    if (input.hideQuestion && found.data.question_id) {
      const { error } = await admin.from("questions").update({ status: "draft" }).eq("id", found.data.question_id);
      if (error) {
        logRouteError("admin/takedown-hide", error);
        return "error";
      }
    }
    const { error } = await admin
      .from("takedown_requests")
      .update({
        status: input.outcome,
        resolution_note: input.note || null,
        resolved_at: now.toISOString(),
        resolved_by: reviewerId,
      })
      .eq("id", input.id);
    if (error) logRouteError("admin/takedown-close", error);
    return error ? "error" : "ok";
  },
};

export type PendingSubmission = {
  id: string;
  company_name: string;
  role: string;
  interview_month: string;
  result: string | null;
  items: { round: string; topic: string; text: string }[];
  tidied: TidiedItem[];
  risk_flags: string[];
  created_at: string;
};

export type OpenTakedown = {
  id: string;
  question_id: string | null;
  reason: string;
  details: string;
  contact_email: string;
  created_at: string;
};

export type ReviewQueue =
  | {
      kind: "ok";
      submissions: PendingSubmission[];
      pendingTotal: number;
      takedowns: OpenTakedown[];
      takedownTotal: number;
      sightings: { questionId: string; title: string; count: number }[];
      requests: { name: string; count: number }[];
    }
  | { kind: "missing" }
  | { kind: "error" };

const QUEUE_PAGE = 20;
const COUNT_ROWS = 1000;
const MAX_PAGES = 50;

type Page = { data: unknown[] | null; error: { code?: string; message: string } | null };

/** The database returns at most 1000 rows a read, so the demand counts are read in pages. */
async function allRows(read: (from: number, to: number) => PromiseLike<Page>): Promise<Page> {
  const rows: unknown[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { data, error } = await read(page * COUNT_ROWS, (page + 1) * COUNT_ROWS - 1);
    if (error) return { data: null, error };
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < COUNT_ROWS) break;
  }
  return { data: rows, error: null };
}

export async function readReviewQueue(): Promise<ReviewQueue> {
  const admin = createSupabaseAdminClient();
  if (!admin) return { kind: "error" };
  const [submissions, takedowns, sightings, requests] = await Promise.all([
    admin
      .from("question_submissions")
      .select("id, company_name, role, interview_month, result, items, tidied, risk_flags, created_at", {
        count: "exact",
      })
      .eq("status", "pending")
      .order("created_at")
      .limit(QUEUE_PAGE),
    admin
      .from("takedown_requests")
      .select("id, question_id, reason, details, contact_email, created_at", { count: "exact" })
      .eq("status", "open")
      .order("created_at")
      .limit(50),
    allRows((from, to) =>
      admin
        .from("question_sightings")
        .select("question_id, questions!inner(title)")
        .eq("status", "pending")
        .order("created_at")
        .range(from, to),
    ),
    allRows((from, to) =>
      admin.from("question_company_requests").select("company_key, company_name").order("created_at").range(from, to),
    ),
  ]);
  const error = submissions.error ?? takedowns.error ?? sightings.error ?? requests.error;
  if (error) {
    if (isMissingRelationError(error)) return { kind: "missing" };
    logRouteError("admin/debrief-queue", error);
    return { kind: "error" };
  }

  const taps = new Map<string, { questionId: string; title: string; count: number }>();
  for (const row of (sightings.data ?? []) as unknown as { question_id: string; questions: { title: string } }[]) {
    const entry = taps.get(row.question_id) ?? { questionId: row.question_id, title: row.questions.title, count: 0 };
    taps.set(row.question_id, { ...entry, count: entry.count + 1 });
  }
  const demand = new Map<string, { name: string; count: number }>();
  for (const row of (requests.data ?? []) as { company_key: string; company_name: string }[]) {
    const key = String(row.company_key);
    const entry = demand.get(key) ?? { name: String(row.company_name), count: 0 };
    demand.set(key, { ...entry, count: entry.count + 1 });
  }

  return {
    kind: "ok",
    submissions: (submissions.data ?? []) as PendingSubmission[],
    pendingTotal: submissions.count ?? 0,
    takedowns: (takedowns.data ?? []) as OpenTakedown[],
    takedownTotal: takedowns.count ?? 0,
    sightings: [...taps.values()].sort((a, b) => b.count - a.count),
    requests: [...demand.values()].sort((a, b) => b.count - a.count).slice(0, 30),
  };
}
