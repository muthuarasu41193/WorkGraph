/** Server-only wiring for practice feedback: the attempt ledger and the AI call. */
import { cache } from "react";

import { runWithAiContext } from "@/lib/ai/context";
import { trackedChatCompletion } from "@/lib/ai/track";
import { isMissingRelationError } from "@/lib/db/missing-relation";
import { groqCompletionSettings } from "@/lib/groq";
import { logRouteError } from "@/lib/security/log";
import { canUse } from "@/lib/subscription/entitlements";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

import { viewQuestion } from "./access";
import { openQuestion } from "./open-source/data";
import { OPEN_BANK } from "./open-source/sources";
import type { PracticeDeps } from "./practice";
import { supabaseQuestionAccessDb } from "./server";

/** The form shows only once the Phase 4 SQL has been run. */
export const practiceAvailable = cache(async (): Promise<boolean> => {
  const admin = createSupabaseAdminClient();
  if (!admin) return false;
  const { error } = await admin.from("practice_attempts").select("id").limit(1);
  if (error) {
    if (!isMissingRelationError(error)) logRouteError("questions/practice-available", error);
    return false;
  }
  return true;
});

function requireAdmin() {
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("practice_unavailable");
  return admin;
}

export function productionPracticeDeps(): PracticeDeps {
  return {
    // Imported text is third-party data with no checklist: it is never sent to the AI.
    view: async (userId, questionId) => {
      if (openQuestion(questionId)) return { state: "refused", reason: "disabled" };
      // A row from an older bundle is still imported text.
      const { data, error } = await requireAdmin().from("questions").select("company_slug").eq("id", questionId).maybeSingle();
      if (error) throw error;
      if (data?.company_slug === OPEN_BANK.slug) return { state: "refused", reason: "disabled" };
      return viewQuestion(userId, questionId, { db: supabaseQuestionAccessDb });
    },
    entitlement: (userId) => canUse(userId, "practice_feedback"),
    sprintCovers: async (userId, questionId) =>
      (await supabaseQuestionAccessDb.sprintCovers?.(userId, questionId)) ?? false,
    async reserve(userId, questionId, source, limit) {
      const { data, error } = await requireAdmin().rpc("reserve_practice_attempt", {
        p_user: userId,
        p_question: questionId,
        p_source: source,
        p_limit: limit,
      });
      if (error) throw error;
      return typeof data === "string" && data ? data : null;
    },
    async release(userId, attemptId) {
      const { error } = await requireAdmin().from("practice_attempts").delete().eq("id", attemptId).eq("user_id", userId);
      if (error) logRouteError("questions/practice-release", error);
    },
    async record(userId, questionId, points) {
      const admin = requireAdmin();
      const { data } = await admin.from("questions").select("topic").eq("id", questionId).maybeSingle();
      const { error } = await admin.from("vault_ai_results").insert({
        user_id: userId,
        kind: "bank",
        question_id: questionId,
        topic: String(data?.topic ?? "").slice(0, 200),
        state: "done",
        ...points,
      });
      // Before the Vault AI SQL is run there is nowhere to keep them.
      if (error && !isMissingRelationError(error)) logRouteError("questions/practice-record", error);
    },
    async complete(system, user, userId) {
      // Tokens and estimated cost are recorded against this person in ai_usage.
      const response = await runWithAiContext({ userId, feature: "practice_feedback" }, () =>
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
  };
}
