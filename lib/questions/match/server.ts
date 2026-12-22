/** Server-only wiring for job matching: the bank, the allowance, the ledger and the AI call. */
import { getAiSpendSummary } from "@/lib/ai/budget";
import { runWithAiContext } from "@/lib/ai/context";
import { trackedChatCompletion } from "@/lib/ai/track";
import { deviceAllowed } from "@/lib/growth/devices";
import { groqCompletionSettings } from "@/lib/groq";
import { logRouteError } from "@/lib/security/log";
import { canUse } from "@/lib/subscription/entitlements";
import { supabasePredictedLedger } from "@/lib/subscription/predicted-ledger";
import { unlocksSince } from "@/lib/subscription/usage";

import { openQuestion } from "../open-source/data";
import { isFreeToRead, OPEN_SOURCES } from "../open-source/sources";
import { loadQuestionBank } from "../server";

import type { MatchDeps } from "./service";

export function sourceCredit(id: string): { source: string; freeToRead: boolean } {
  const meta = openQuestion(id);
  if (!meta) return { source: "", freeToRead: false };
  const source = OPEN_SOURCES[meta.source];
  return { source: `${source.name} (${source.licence})`, freeToRead: isFreeToRead(meta) };
}

export function productionMatchDeps(): MatchDeps {
  return {
    entitlement: (userId) => canUse(userId, "question_unlock"),
    deviceAllowed: (userId) => deviceAllowed(userId),
    questions: async () => (await loadQuestionBank()).questions,
    meta: openQuestion,
    credit: sourceCredit,
    ledger: supabasePredictedLedger,
    unlocked: unlocksSince,
    async aiAvailable() {
      if (!process.env.GROQ_API_KEY?.trim()) return false;
      // Null means the AI cost tables are missing: no cost tracking, so no predicted questions.
      const spend = await getAiSpendSummary();
      return spend !== null && spend.monthSpendUsd < spend.budgetUsd;
    },
    async complete(system, user, userId) {
      // Tokens and estimated cost are recorded against this person in ai_usage.
      const response = await runWithAiContext({ userId, feature: "question_predict" }, () =>
        trackedChatCompletion({
          ...groqCompletionSettings(3500),
          temperature: 0.3,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        }),
      );
      return response.choices[0]?.message?.content ?? "";
    },
    onError: (error) => logRouteError("questions/match", error),
  };
}
