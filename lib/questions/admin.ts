/**
 * Staff edits to the question bank. Order: permission, validation, audit entry, then the change.
 * The audit entry comes first: no audit trail means no change.
 */
import { z } from "zod";

import { can } from "@/lib/admin/permissions";
import { fail, setupRequired, type ActionResult, type AuditEntry, type Result } from "@/lib/admin/store";
import type { Actor } from "@/lib/admin/user-actions";
import { isMissingRelationError } from "@/lib/db/missing-relation";
import { companyKey } from "@/lib/jobs-search/filters";
import { logRouteError } from "@/lib/security/log";

import { DIFFICULTIES, DRIVE_TYPES, EXPERIENCE_LEVELS, LABELS, ROUNDS, STATUSES } from "./taxonomy";

const slug = z.string().trim().regex(/^[a-z0-9][a-z0-9-]{0,63}$/, "Use lower-case letters, digits and hyphens.");
const emptyToNull = (value: unknown) => (typeof value === "string" && value.trim() === "" ? null : value);

const questionSchema = z
  .object({
    action: z.literal("save_question"),
    id: z.string().uuid().optional(),
    companySlug: slug,
    title: z.string().trim().min(8).max(200),
    role: z.string().trim().min(2).max(80),
    round: z.enum(ROUNDS),
    topic: z.string().trim().min(2).max(60),
    difficulty: z.enum(DIFFICULTIES),
    experienceLevel: z.enum(EXPERIENCE_LEVELS),
    driveType: z.enum(DRIVE_TYPES),
    location: z.preprocess(emptyToNull, z.string().trim().min(2).max(80).nullable()),
    label: z.enum(LABELS),
    status: z.enum(STATUSES),
    lastReportedOn: z.preprocess(emptyToNull, z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable()),
    body: z.string().trim().min(1).max(8000),
    checklist: z.array(z.string().trim().min(1).max(300)).max(20),
  })
  .refine((q) => q.label === "reported" || q.lastReportedOn === null, {
    message: "A practice question has no reported date.",
    path: ["lastReportedOn"],
  });

const actionSchema = z.union([
  questionSchema,
  z.object({ action: z.literal("set_reviewed"), id: z.string().uuid(), reviewed: z.boolean() }),
  z.object({
    action: z.literal("save_company"),
    slug,
    name: z.string().trim().min(1).max(80),
    // Spelled like jobs.company_key, or the company page finds no jobs.
    jobKeys: z
      .array(z.string().trim().min(1).max(80))
      .max(20)
      .transform((keys) => [...new Set(keys.map(companyKey).filter(Boolean))]),
  }),
]);

export type QuestionAdminAction = z.infer<typeof actionSchema>;
export type QuestionInput = z.infer<typeof questionSchema>;
export type CompanyInput = { slug: string; name: string; jobKeys: string[] };

export type QuestionAdminStore = {
  insertAudit(entry: AuditEntry): Promise<Result<null>>;
  saveQuestion(input: QuestionInput, now: Date): Promise<Result<{ id: string }>>;
  setReviewed(id: string, reviewerId: string | null, now: Date): Promise<Result<boolean>>;
  saveCompany(input: CompanyInput): Promise<Result<null>>;
};

function auditDetails(action: QuestionAdminAction): Record<string, unknown> {
  if (action.action === "save_company") return { slug: action.slug };
  if (action.action === "set_reviewed") return { id: action.id, reviewed: action.reviewed };
  return { id: action.id ?? null, company: action.companySlug, status: action.status, label: action.label };
}

async function apply(
  store: QuestionAdminStore,
  actor: Actor,
  action: QuestionAdminAction,
  now: Date,
): Promise<Result<Record<string, unknown>>> {
  if (action.action === "save_company") {
    const saved = await store.saveCompany(action);
    return saved.kind === "ok" ? { kind: "ok", value: {} } : saved;
  }
  if (action.action === "set_reviewed") {
    const saved = await store.setReviewed(action.id, action.reviewed ? actor.id : null, now);
    if (saved.kind !== "ok") return saved;
    return saved.value ? { kind: "ok", value: {} } : { kind: "error" };
  }
  return store.saveQuestion(action, now);
}

export async function handleQuestionAdminAction(
  deps: { store: QuestionAdminStore; now?: Date },
  actor: Actor,
  body: unknown,
): Promise<ActionResult> {
  if (!can(actor.role, "write")) return fail("forbidden", "Your role is read-only.");
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return fail("invalid", issue ? `${issue.path.join(".") || "Input"}: ${issue.message}` : "Check the form.");
  }

  const audit = await deps.store.insertAudit({
    actorId: actor.id,
    action: `question.${parsed.data.action}`,
    targetUserId: null,
    details: auditDetails(parsed.data),
  });
  if (audit.kind === "missing") return setupRequired();
  if (audit.kind === "error") return fail("failed", "Could not write the audit log, so nothing was changed.");

  try {
    const outcome = await apply(deps.store, actor, parsed.data, deps.now ?? new Date());
    if (outcome.kind === "ok") return { ok: true, data: outcome.value };
    if (outcome.kind === "missing") return fail("setup_required", "Run supabase/question-bank-run-now.sql first.");
  } catch (error) {
    if (isMissingRelationError(error)) return fail("setup_required", "Run supabase/question-bank-run-now.sql first.");
    logRouteError("admin/questions", error);
  }
  return fail("failed", "The change could not be saved. A company cannot have the same title twice for one role.");
}
