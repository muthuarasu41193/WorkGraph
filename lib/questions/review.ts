/**
 * Staff decisions on contributions. Order: permission, validation, audit entry, then the change.
 * No audit trail means no change.
 */
import { z } from "zod";

import { can } from "@/lib/admin/permissions";
import { fail, setupRequired, type ActionResult, type AuditEntry, type Result } from "@/lib/admin/store";
import type { Actor } from "@/lib/admin/user-actions";

import { MAX_LINES, REWARDED_PER_MONTH } from "./contribute";
import type { Rpc } from "./contribute-store";
import { DIFFICULTIES, ROUNDS } from "./taxonomy";

const slug = z.string().trim().regex(/^[a-z0-9][a-z0-9-]{0,63}$/, "Use lower-case letters, digits and hyphens.");

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("approve_debrief"),
    id: z.string().uuid(),
    companySlug: slug,
    companyName: z.string().trim().min(1).max(80),
    role: z.string().trim().min(2, "Enter the role.").max(80),
    items: z
      .array(
        z.object({
          title: z.string().trim().min(8, "A title needs at least 8 characters.").max(200),
          body: z.string().trim().min(1, "A question has no text.").max(8000),
          round: z.enum(ROUNDS),
          topic: z.string().trim().min(2).max(60),
          difficulty: z.enum(DIFFICULTIES),
        }),
      )
      .min(1, "Keep at least one question, or reject the report.")
      .max(MAX_LINES)
      .refine(
        (items) => new Set(items.map((item) => item.title.toLowerCase())).size === items.length,
        "Two questions have the same title.",
      ),
  }),
  z.object({ action: z.literal("reject_debrief"), id: z.string().uuid(), note: z.string().trim().max(500) }),
  z.object({ action: z.literal("review_sightings"), questionId: z.string().uuid(), approve: z.boolean() }),
  z.object({
    action: z.literal("close_takedown"),
    id: z.string().uuid(),
    outcome: z.enum(["resolved", "dismissed"]),
    hideQuestion: z.boolean(),
    note: z.string().trim().max(500),
  }),
]);

export type ReviewAction = z.infer<typeof actionSchema>;

export type ReviewStore = {
  insertAudit(entry: AuditEntry): Promise<Result<null>>;
  rpc: Rpc;
  closeTakedown(
    input: Extract<ReviewAction, { action: "close_takedown" }>,
    reviewerId: string,
    now: Date,
  ): Promise<"ok" | "not_found" | "missing" | "error">;
};

function problem(status: string): ActionResult {
  if (status === "missing") return fail("setup_required", "Run supabase/question-bank-run-now.sql first.");
  if (status === "duplicate_title") {
    return fail("invalid", "A draft or Practice question already has one of these titles. Change that title.");
  }
  if (status === "not_found" || status === "already") return fail("invalid", "This was already dealt with.");
  return fail("failed", "The change could not be saved.");
}

function auditDetails(action: ReviewAction): Record<string, unknown> {
  if (action.action === "review_sightings") return { questionId: action.questionId, approve: action.approve };
  if (action.action === "close_takedown") {
    return { id: action.id, outcome: action.outcome, hideQuestion: action.hideQuestion };
  }
  return { id: action.id };
}

async function apply(store: ReviewStore, actor: Actor, action: ReviewAction, now: Date): Promise<ActionResult> {
  if (action.action === "approve_debrief") {
    const result = await store.rpc("approve_debrief", {
      p_submission: action.id,
      p_reviewer: actor.id,
      p_company_slug: action.companySlug,
      p_company_name: action.companyName,
      p_role: action.role,
      p_items: action.items,
      p_reward_cap: REWARDED_PER_MONTH,
    });
    if (result.status !== "approved") return problem(result.status);
    return { ok: true, data: { questionIds: result.question_ids, reward: result.reward } };
  }
  if (action.action === "reject_debrief") {
    const result = await store.rpc("reject_debrief", {
      p_submission: action.id,
      p_reviewer: actor.id,
      p_note: action.note || null,
    });
    return result.status === "rejected" ? { ok: true, data: {} } : problem(result.status);
  }
  if (action.action === "review_sightings") {
    const result = await store.rpc("review_sightings", {
      p_question: action.questionId,
      p_reviewer: actor.id,
      p_approve: action.approve,
    });
    return result.status === "ok" ? { ok: true, data: {} } : problem(result.status);
  }
  const closed = await store.closeTakedown(action, actor.id, now);
  return closed === "ok" ? { ok: true, data: {} } : problem(closed);
}

export async function handleReviewAction(
  deps: { store: ReviewStore; now?: Date },
  actor: Actor,
  body: unknown,
): Promise<ActionResult> {
  if (!can(actor.role, "write")) return fail("forbidden", "Your role is read-only.");
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) return fail("invalid", parsed.error.issues[0]?.message ?? "Check the form.");

  const audit = await deps.store.insertAudit({
    actorId: actor.id,
    action: `question.${parsed.data.action}`,
    targetUserId: null,
    details: auditDetails(parsed.data),
  });
  if (audit.kind === "missing") return setupRequired();
  if (audit.kind === "error") return fail("failed", "Could not write the audit log, so nothing was changed.");
  return apply(deps.store, actor, parsed.data, deps.now ?? new Date());
}
