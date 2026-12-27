/**
 * Server-only wiring for Vault AI. Rows are written with the service role after the access
 * check, and every query is filtered by the session's user id.
 * Missing tables (SQL not run yet) read as "feature off".
 */
import { cache } from "react";

import { runWithAiContext } from "@/lib/ai/context";
import { dailyAiCalls } from "@/lib/ai/gate";
import { trackedChatCompletion } from "@/lib/ai/track";
import { isMissingRelationError } from "@/lib/db/missing-relation";
import { groqCompletionSettings } from "@/lib/groq";
import { viewQuestion } from "@/lib/questions/access";
import { openQuestion } from "@/lib/questions/open-source/data";
import { OPEN_BANK } from "@/lib/questions/open-source/sources";
import { loadQuestionBank, supabaseQuestionAccessDb } from "@/lib/questions/server";
import type { QuestionSummary, Round } from "@/lib/questions/taxonomy";
import { logRouteError } from "@/lib/security/log";
import { canUse } from "@/lib/subscription/entitlements";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

import { guideGrounding, type AiDeps, type Source } from "./ai";
import { vaultAiSwitchedOn } from "./ai-flag";
import type { MockDeps, MockLevel, MockRow, MockSession, PoolQuestion } from "./ai-mock";
import type { TopicResult } from "./ai-topics";
import type { PrepTarget } from "./prep";
import { guideFor, listPurchasedGuides } from "./prep-server";
import type { QuestionCategory } from "./rounds";

const USES = "vault_ai_uses";
const SESSIONS = "vault_mock_sessions";
const RESULTS = "vault_ai_results";
/** A claim older than this belongs to a request that died. */
const STALE_CLAIM_MS = 2 * 60_000;
const MAX_RESULTS = 500;
const DUPLICATE_KEY = "23505";

function requireAdmin() {
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("vault_ai_unavailable");
  return admin;
}

let tablesSeen = false;

/** Shown only once the SQL has been run and the switch is not off. */
export const vaultAiAvailable = cache(async (): Promise<boolean> => {
  if (!vaultAiSwitchedOn()) return false;
  if (tablesSeen) return true;
  const admin = createSupabaseAdminClient();
  if (!admin) return false;
  for (const table of [USES, SESSIONS, RESULTS]) {
    const { error } = await admin.from(table).select("id").limit(1);
    if (error) {
      if (!isMissingRelationError(error)) logRouteError("vault/ai-available", error);
      return false;
    }
  }
  tablesSeen = true;
  return true;
});

async function guideSource(userId: string, experienceId: string, questionId: string): Promise<Source> {
  const found = await guideFor(userId, experienceId);
  if (!found) return { state: "not_found" };
  if (!found.unlocked) return { state: "locked" };
  const question = found.guide.rounds_data.flatMap((round) => round.questions ?? []).find((q) => q.id === questionId);
  return question ? { state: "open", grounding: guideGrounding(question) } : { state: "not_found" };
}

async function bankSource(userId: string, questionId: string): Promise<Source> {
  // Imported text is third-party data: it is never sent to the AI.
  if (openQuestion(questionId)) return { state: "refused" };
  const { data, error } = await requireAdmin()
    .from("questions")
    .select("company_slug,topic")
    .eq("id", questionId)
    .eq("status", "published")
    .maybeSingle();
  if (error) throw error;
  if (!data) return { state: "not_found" };
  if (data.company_slug === OPEN_BANK.slug) return { state: "refused" };
  const view = await viewQuestion(userId, questionId, { db: supabaseQuestionAccessDb });
  if (view.state === "not_found" || view.state === "refused") return { state: view.state };
  if (view.state !== "open") return { state: "locked" };
  return {
    state: "open",
    grounding: {
      question: view.content.body,
      topic: String(data.topic ?? ""),
      sections: [],
      checklist: view.content.checklist,
    },
  };
}

const ROUND_CATEGORY: Record<Round, QuestionCategory> = {
  coding: "technical",
  technical: "technical",
  system_design: "technical",
  managerial: "managerial",
  hr: "behavioural",
  aptitude: "other",
};

function bankPoolQuestion(question: QuestionSummary): PoolQuestion {
  return {
    target: { kind: "bank", questionId: question.id },
    role: question.role,
    level: question.experienceLevel,
    category: ROUND_CATEGORY[question.round],
    difficulty: question.difficulty,
    topic: question.topic,
  };
}

function guideLevel(level: string | null): MockLevel {
  if (!level?.trim()) return "any";
  return /fresh|entry|intern|graduate|junior/i.test(level) ? "fresher" : "experienced";
}

async function guidePool(userId: string, experienceId: string): Promise<PoolQuestion[]> {
  const found = await guideFor(userId, experienceId);
  if (!found?.unlocked) return [];
  const { guide } = found;
  return guide.rounds_data.flatMap((round) =>
    (round.questions ?? []).map((question) => ({
      target: { kind: "guide" as const, experienceId, questionId: question.id },
      role: guide.role,
      level: guideLevel(guide.level),
      // Draft questions may not have a category yet.
      category: question.category || "other",
      difficulty: question.difficulty ?? round.difficulty ?? null,
      topic: guideGrounding(question).topic,
    })),
  );
}

/** WorkGraph's own bank questions this person has already opened, or all of them when unlimited. */
async function bankPool(userId: string): Promise<PoolQuestion[]> {
  const bank = await loadQuestionBank();
  const own = bank.questions.filter((q) => q.companySlug !== OPEN_BANK.slug && !openQuestion(q.id));
  if (!own.length) return [];
  const entitlement = await canUse(userId, "question_unlock");
  if (entitlement.reason !== "ok" && entitlement.reason !== "limit_reached") return [];
  if (entitlement.limit === -1) return own.map(bankPoolQuestion);
  const { data, error } = await requireAdmin().from("question_unlocks").select("question_id").eq("user_id", userId);
  if (error) {
    if (isMissingRelationError(error)) return [];
    throw error;
  }
  const unlocked = new Set((data ?? []).map((row) => String(row.question_id)));
  return own.filter((q) => unlocked.has(q.id)).map(bankPoolQuestion);
}

/** Guides this person has practised, such as free ones that have no purchase row. */
async function practisedGuideIds(userId: string): Promise<string[]> {
  const { data, error } = await requireAdmin()
    .from(RESULTS)
    .select("experience_id")
    .eq("user_id", userId)
    .eq("kind", "guide")
    .order("created_at", { ascending: false })
    .limit(MAX_RESULTS);
  if (error) throw error;
  return (data ?? []).map((row) => String(row.experience_id));
}

/** Everything a mock can draw from: the bank and the guides this person bought or practised, or one guide. */
export async function loadMockPool(userId: string, experienceId?: string): Promise<PoolQuestion[]> {
  if (experienceId) return guidePool(userId, experienceId);
  const soft = (scope: string) => (error: unknown) => {
    logRouteError(scope, error);
    return [];
  };
  const [purchased, practised] = await Promise.all([
    listPurchasedGuides(userId).catch(soft("vault/ai-pool-purchases")),
    practisedGuideIds(userId).catch(soft("vault/ai-pool-practised")),
  ]);
  const guideIds = [...new Set([...purchased.map((guide) => guide.id), ...practised])];
  const pools = await Promise.all([
    bankPool(userId).catch(soft("vault/ai-pool-bank")),
    ...guideIds.map((id) => guidePool(userId, id).catch(soft("vault/ai-pool-guide"))),
  ]);
  return pools.flat();
}

const targetColumns = (target: PrepTarget) => ({
  kind: target.kind,
  experience_id: target.experienceId ?? null,
  question_id: target.questionId,
});

export function productionAiDeps(): MockDeps {
  const base: AiDeps = {
    source: (userId, target) =>
      target.kind === "guide"
        ? guideSource(userId, target.experienceId, target.questionId)
        : bankSource(userId, target.questionId),
    entitlement: (userId) => canUse(userId, "practice_feedback"),
    dailyCalls: (userId) => dailyAiCalls(userId),
    async reserve(userId, kind, limit) {
      const { data, error } = await requireAdmin().rpc("reserve_vault_ai_use", {
        p_user: userId,
        p_kind: kind,
        p_limit: limit,
      });
      if (error) throw error;
      return typeof data === "string" && data ? data : null;
    },
    async release(userId, useId) {
      const { error } = await requireAdmin().from(USES).delete().eq("id", useId).eq("user_id", userId);
      if (error) logRouteError("vault/ai-release", error);
    },
    async complete(system, user, userId, kind) {
      // Tokens and estimated cost are recorded against this person in ai_usage.
      const response = await runWithAiContext({ userId, feature: `vault_${kind}` }, () =>
        trackedChatCompletion({
          ...groqCompletionSettings(2000),
          temperature: 0.2,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        }),
      );
      return response.choices[0]?.message?.content ?? "";
    },
    async record(userId, row) {
      const { error } = await requireAdmin()
        .from(RESULTS)
        .insert({
          user_id: userId,
          ...targetColumns(row.target),
          topic: row.topic.slice(0, 200),
          state: "done",
          covered: row.covered,
          missed: row.missed,
        });
      if (error) {
        logRouteError("vault/ai-record", error);
        throw error;
      }
    },
  };

  return {
    ...base,
    pool: loadMockPool,
    async createSession(userId, session) {
      const { data, error } = await requireAdmin()
        .from(SESSIONS)
        .insert({ user_id: userId, use_id: session.useId, settings: session.settings, questions: session.questions })
        .select("id")
        .single();
      if (error) throw error;
      return String(data.id);
    },
    async session(userId, id) {
      const { data, error } = await requireAdmin()
        .from(SESSIONS)
        .select("id,use_id,settings,questions,created_at")
        .eq("id", id)
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return {
        id: String(data.id),
        useId: data.use_id as string | null,
        startedAt: String(data.created_at),
        settings: data.settings as MockSession["settings"],
        questions: data.questions as MockSession["questions"],
      };
    },
    async answers(userId, sessionId) {
      const { data, error } = await requireAdmin()
        .from(RESULTS)
        .select("position,state,covered,missed,topic")
        .eq("session_id", sessionId)
        .eq("user_id", userId);
      if (error) throw error;
      return (data ?? []) as MockRow[];
    },
    async claim(userId, sessionId, position, question) {
      const admin = requireAdmin();
      const stale = await admin
        .from(RESULTS)
        .delete()
        .eq("session_id", sessionId)
        .eq("user_id", userId)
        .eq("position", position)
        .eq("state", "pending")
        .lt("created_at", new Date(Date.now() - STALE_CLAIM_MS).toISOString());
      if (stale.error) throw stale.error;
      const { error } = await admin.from(RESULTS).insert({
        user_id: userId,
        ...targetColumns(question.target),
        topic: question.topic.slice(0, 200),
        session_id: sessionId,
        position,
        state: "pending",
      });
      if (error?.code === DUPLICATE_KEY) return false;
      if (error) throw error;
      return true;
    },
    async finish(userId, sessionId, position, result) {
      const { error } = await requireAdmin()
        .from(RESULTS)
        .update(result)
        .eq("session_id", sessionId)
        .eq("user_id", userId)
        .eq("position", position);
      if (error) throw error;
    },
    async unclaim(userId, sessionId, position) {
      const { error } = await requireAdmin()
        .from(RESULTS)
        .delete()
        .eq("session_id", sessionId)
        .eq("user_id", userId)
        .eq("position", position)
        .eq("state", "pending");
      if (error) logRouteError("vault/ai-unclaim", error);
    },
  };
}

export async function rateAiUse(userId: string, useId: string, useful: boolean): Promise<boolean> {
  const { data, error } = await requireAdmin()
    .from(USES)
    .update({ useful })
    .eq("id", useId)
    .eq("user_id", userId)
    .select("id");
  if (error) throw error;
  return (data ?? []).length > 0;
}

/** Points covered and missed on evaluated answers, for weak topics. `userId` must be the signed-in user. */
export async function loadTopicResults(userId: string): Promise<TopicResult[]> {
  const { data, error } = await requireAdmin()
    .from(RESULTS)
    .select("topic,covered,missed,created_at")
    .eq("user_id", userId)
    .eq("state", "done")
    .order("created_at", { ascending: false })
    .limit(MAX_RESULTS);
  if (error) throw error;
  return (data ?? []).map((row) => ({
    topic: String(row.topic),
    covered: (row.covered as string[]).length,
    missed: (row.missed as string[]).length,
    createdAt: String(row.created_at),
  }));
}
