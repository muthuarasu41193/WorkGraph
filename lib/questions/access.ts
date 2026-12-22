/**
 * Who may read a question's text. Server-only. The one path to question_content.
 * canUse() decides the person's allowance (suspension, blocks, grants, plan, free cap);
 * the database function takes the last place atomically.
 */
import { canUse, type Entitlement } from "@/lib/subscription/entitlements";
import { uuidSchema } from "@/lib/validation/primitives";

import type { QuestionContent } from "./taxonomy";

export type UnlockStatus = "unlocked" | "already" | "unlimited" | "limit" | "not_found";

export type QuestionAccessDb = {
  /** True when this person opened this published question before. */
  hasUnlock(userId: string, questionId: string): Promise<boolean>;
  /** unlock_question() in the database. */
  unlock(userId: string, questionId: string, limit: number): Promise<{ status: UnlockStatus; used: number }>;
  /** Text of a published question, read with the service role. */
  readContent(questionId: string): Promise<QuestionContent | null>;
  /** Unlocks earned by contributing and not yet used. Absent means none. */
  bonusBalance?(userId: string): Promise<number>;
  /** A running Company Sprint for this question's company. Absent means none. */
  sprintCovers?(userId: string, questionId: string): Promise<boolean>;
  /** True for a question that is free to everyone (licence). Opening it uses nothing. */
  isFree?(questionId: string): boolean;
  /** Predicted questions this month, which share the free allowance. Absent means none. */
  predictedUsed?(userId: string): Promise<number>;
  /** Takes back an unlock paid from the free month. False when it was not one (an earned unlock). */
  revokeFreeUnlock?(userId: string, questionId: string): Promise<boolean>;
  /** False when this browser is over the account's device limit. Absent means allowed. */
  deviceAllowed?(userId: string): Promise<boolean>;
};

export type QuestionAccessDeps = {
  db: QuestionAccessDb;
  entitlement?: (userId: string) => Promise<Entitlement>;
};

export type Allowance = { used: number; limit: number; resetsAt: string | null; bonus?: number };

export type QuestionView =
  | { state: "open"; content: QuestionContent; allowance: Allowance }
  | { state: "locked"; allowance: Allowance }
  | { state: "limit"; allowance: Allowance }
  | { state: "not_found" }
  | { state: "refused"; reason: "suspended" | "blocked" | "disabled" | "unavailable" | "devices" };

const NO_ALLOWANCE_NEEDED: Allowance = { used: 0, limit: -1, resetsAt: null };

const readEntitlement = (userId: string) => canUse(userId, "question_unlock");

function allowanceOf(entitlement: Entitlement, used = entitlement.used): Allowance {
  return { used, limit: entitlement.limit, resetsAt: entitlement.resetsAt };
}

/** A person with no allowance left may still reread what they opened; anyone refused may not. */
function refusal(entitlement: Entitlement): QuestionView | null {
  const { reason } = entitlement;
  if (reason === "ok" || reason === "limit_reached") return null;
  return { state: "refused", reason };
}

async function open(deps: QuestionAccessDeps, questionId: string, allowance: Allowance): Promise<QuestionView> {
  const content = await deps.db.readContent(questionId);
  return content ? { state: "open", content, allowance } : { state: "not_found" };
}

/** Looking never uses up an unlock. */
export async function viewQuestion(
  userId: string,
  questionId: string,
  deps: QuestionAccessDeps,
): Promise<QuestionView> {
  if (!uuidSchema.safeParse(userId).success || !uuidSchema.safeParse(questionId).success) {
    return { state: "not_found" };
  }
  if (deps.db.isFree?.(questionId)) return open(deps, questionId, NO_ALLOWANCE_NEEDED);
  const entitlement = await (deps.entitlement ?? readEntitlement)(userId);
  const refused = refusal(entitlement);
  if (refused) return refused;
  if (!(await deps.db.deviceAllowed?.(userId) ?? true)) return { state: "refused", reason: "devices" };
  if (
    entitlement.limit === -1 ||
    (await deps.db.hasUnlock(userId, questionId)) ||
    (await deps.db.sprintCovers?.(userId, questionId))
  ) {
    return open(deps, questionId, allowanceOf(entitlement));
  }
  const bonus = (await deps.db.bonusBalance?.(userId)) ?? 0;
  const allowance = bonus > 0 ? { ...allowanceOf(entitlement), bonus } : allowanceOf(entitlement);
  return { state: entitlement.allowed || bonus > 0 ? "locked" : "limit", allowance };
}

/** The explicit "open this question" action. */
export async function unlockQuestion(
  userId: string,
  questionId: string,
  deps: QuestionAccessDeps,
): Promise<QuestionView> {
  if (!uuidSchema.safeParse(userId).success || !uuidSchema.safeParse(questionId).success) {
    return { state: "not_found" };
  }
  if (deps.db.isFree?.(questionId)) return open(deps, questionId, NO_ALLOWANCE_NEEDED);
  const entitlement = await (deps.entitlement ?? readEntitlement)(userId);
  const refused = refusal(entitlement);
  if (refused) return refused;
  if (!(await deps.db.deviceAllowed?.(userId) ?? true)) return { state: "refused", reason: "devices" };

  // A Sprint opens its company without using up a free unlock.
  if (await deps.db.sprintCovers?.(userId, questionId)) {
    return open(deps, questionId, allowanceOf(entitlement));
  }

  // The database counts unlocks only, so predicted questions come off the limit here.
  const predicted = entitlement.limit === -1 ? 0 : ((await deps.db.predictedUsed?.(userId)) ?? 0);
  const limit = entitlement.limit === -1 ? -1 : Math.max(0, entitlement.limit - predicted);
  const result = await deps.db.unlock(userId, questionId, limit);
  if (result.status === "not_found") return { state: "not_found" };
  let spent = predicted;
  if (result.status === "unlocked" && entitlement.limit !== -1) {
    // Predicted questions may have been written since the check above.
    spent = (await deps.db.predictedUsed?.(userId)) ?? 0;
    if (result.used + spent > entitlement.limit && (await deps.db.revokeFreeUnlock?.(userId, questionId))) {
      return { state: "limit", allowance: allowanceOf(entitlement, entitlement.limit) };
    }
  }
  const allowance = allowanceOf(entitlement, result.used + spent);
  if (result.status === "limit") return { state: "limit", allowance };
  return open(deps, questionId, allowance);
}
