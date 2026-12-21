/**
 * POST handlers for contributing. Order: same origin, open flag, sign-in, rate limit,
 * validation, then one database function that enforces the caps again.
 */
import { NextResponse } from "next/server";
import { z } from "zod";

import { supabaseAccessDb } from "@/lib/access/db";
import { isSameOrigin } from "@/lib/admin/route-helpers";
import { getSessionUser, type SessionUser } from "@/lib/auth/session-server";
import { checkRateLimit, clientIp } from "@/lib/hidden-opportunities/rate-limit";
import { companyKey } from "@/lib/jobs-search/filters";
import { logRouteError } from "@/lib/security/log";
import { uuidSchema } from "@/lib/validation/primitives";

import {
  DAILY_COMPANY_REQUEST_CAP,
  DAILY_SIGHTING_CAP,
  DAILY_SUBMISSION_CAP,
  DAILY_TAKEDOWN_CAP,
  DEBRIEF_ATTESTATION_VERSION,
  LINE_MAX,
  MAX_LINES,
  MONTHS_BACK,
  PENDING_CAP,
  RESULTS,
  TAKEDOWN_REASONS,
} from "./contribute";
import { supabaseRpc, type Rpc, type RpcResult } from "./contribute-store";
import { contributionsEnabled } from "./flags";
import { redact } from "./redact";
import { DRIVE_TYPES, EXPERIENCE_LEVELS, ROUNDS } from "./taxonomy";
import { tidyDebrief, type CompleteText } from "./tidy";

export type ContributeDeps = {
  rpc?: Rpc;
  getUser?: () => Promise<Pick<SessionUser, "id"> | null>;
  /** True when the account may not act: suspended, or its status could not be read. */
  isBarred?: (userId: string) => Promise<boolean>;
  rateLimit?: typeof checkRateLimit;
  ip?: typeof clientIp;
  enabled?: boolean;
  complete?: CompleteText;
  now?: Date;
};

function answer(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}
const fail = (status: number, error: string) => answer({ ok: false, error }, status);

const TOO_FAST = "Too many requests. Wait a little and try again.";

function fromStore(result: RpcResult, tooMany: string): NextResponse {
  switch (result.status) {
    case "ok":
    case "already":
      return answer({ ok: true, state: result.status }, 200);
    case "too_many":
      return fail(429, tooMany);
    case "not_found":
      return fail(404, "That question was not found.");
    case "missing":
      return fail(503, "This is not available yet.");
    default:
      return fail(500, "Could not save this. Try again shortly.");
  }
}

async function barred(userId: string): Promise<boolean> {
  const status = await supabaseAccessDb.readSuspended(userId);
  return status.kind === "error" || (status.kind === "ok" && status.value);
}

/** Trimmed, with control characters (which the database refuses) turned into spaces. */
const clean = () => z.string().transform((value) => value.replace(/\p{Cc}+/gu, " ").trim());

function monthSchema(now: Date) {
  return z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Choose the month of the interview.")
    .refine((value) => {
      const [year, month] = value.split("-").map(Number);
      const age = (now.getUTCFullYear() - year) * 12 + (now.getUTCMonth() + 1 - month);
      return age >= 0 && age <= MONTHS_BACK;
    }, `The interview must be in the last ${MONTHS_BACK} months.`);
}

export function debriefSchema(now: Date) {
  return z.object({
    company: clean().pipe(z.string().min(1, "Enter the company.").max(80)),
    role: clean().pipe(z.string().min(2, "Enter the role.").max(80)),
    month: monthSchema(now),
    experienceLevel: z.enum(EXPERIENCE_LEVELS),
    driveType: z.enum(DRIVE_TYPES),
    result: z.enum(RESULTS).nullable(),
    lines: z
      .array(
        z.object({
          round: z.enum(ROUNDS),
          topic: clean().pipe(z.string().min(2, "Pick a topic for each question.").max(60)),
          text: clean().pipe(z.string().min(10, "Write at least a short sentence for each question.").max(LINE_MAX)),
        }),
      )
      .min(1, "Add at least one question.")
      .max(MAX_LINES),
    attested: z.literal(true, { errorMap: () => ({ message: "Confirm the statements before sending." }) }),
    attestationVersion: z.literal(DEBRIEF_ATTESTATION_VERSION, {
      errorMap: () => ({ message: "The statements have changed. Reload the page." }),
    }),
  });
}

type Gate = { user: Pick<SessionUser, "id">; body: unknown } | { response: NextResponse };

/** The checks every signed-in contribution shares. */
async function gate(request: Request, deps: ContributeDeps, scope: string, limit: number): Promise<Gate> {
  if (!isSameOrigin(request)) return { response: fail(403, "Not allowed.") };
  const user = await (deps.getUser ?? getSessionUser)();
  if (!user) return { response: fail(401, "Sign in first.") };
  const rate = (deps.rateLimit ?? checkRateLimit)(`${scope}:${user.id}`, { limit, windowMs: 60_000 });
  if (!rate.allowed) return { response: fail(429, TOO_FAST) };
  if (await (deps.isBarred ?? barred)(user.id)) return { response: fail(403, "Your account cannot do this.") };
  return { user, body: await request.json().catch(() => null) };
}

async function safely(scope: string, run: () => Promise<NextResponse>): Promise<NextResponse> {
  try {
    return await run();
  } catch (error) {
    logRouteError(scope, error);
    return fail(500, "Could not save this. Try again shortly.");
  }
}

/** People with a report being processed right now, so parallel sends cost one AI call. */
const sending = new Set<string>();

export function handleDebrief(request: Request, deps: ContributeDeps = {}) {
  return safely("questions/debrief", async () => {
    if (!(deps.enabled ?? contributionsEnabled())) return fail(404, "This is not open yet.");
    const passed = await gate(request, deps, "debrief", 5);
    if ("response" in passed) return passed.response;
    const parsed = debriefSchema(deps.now ?? new Date()).safeParse(passed.body);
    if (!parsed.success) return fail(400, parsed.error.issues[0]?.message ?? "Check the form.");

    const input = parsed.data;
    const rpc = deps.rpc ?? supabaseRpc;
    const full = "You have reports waiting for review. Send more after they are checked.";
    const caps = { p_user: passed.user.id, p_pending_cap: PENDING_CAP, p_daily_cap: DAILY_SUBMISSION_CAP };
    const room = await rpc("submit_debrief", { ...caps, p_row: null });
    if (room.status !== "ok") return fromStore(room, full);

    if (sending.has(passed.user.id)) return fail(429, TOO_FAST);
    sending.add(passed.user.id);
    const tidy = await tidyDebrief(input.lines, passed.user.id, deps.complete).finally(() =>
      sending.delete(passed.user.id),
    );
    const result = await rpc("submit_debrief", {
      ...caps,
      p_row: {
        company_name: redact(input.company).text.slice(0, 80),
        role: redact(input.role).text.slice(0, 80),
        interview_month: `${input.month}-01`,
        experience_level: input.experienceLevel,
        drive_type: input.driveType,
        result: input.result,
        items: tidy.items,
        tidied: tidy.tidied,
        risk_flags: tidy.flags,
        attestation_version: input.attestationVersion,
      },
    });
    return fromStore(result, full);
  });
}

export function handleSighting(request: Request, questionId: string, deps: ContributeDeps = {}) {
  return safely("questions/sighting", async () => {
    if (!(deps.enabled ?? contributionsEnabled())) return fail(404, "This is not open yet.");
    const passed = await gate(request, deps, "sighting", 20);
    if ("response" in passed) return passed.response;
    if (!uuidSchema.safeParse(questionId).success) return fail(404, "That question was not found.");
    const result = await (deps.rpc ?? supabaseRpc)("record_sighting", {
      p_user: passed.user.id,
      p_question: questionId,
      p_daily_cap: DAILY_SIGHTING_CAP,
    });
    return fromStore(result, "That is enough for today. Thank you.");
  });
}

const companyRequestSchema = z.object({ company: clean().pipe(z.string().min(2).max(80)) });

export function handleCompanyRequest(request: Request, deps: ContributeDeps = {}) {
  return safely("questions/company-request", async () => {
    const passed = await gate(request, deps, "company-request", 10);
    if ("response" in passed) return passed.response;
    const parsed = companyRequestSchema.safeParse(passed.body);
    const name = parsed.success ? redact(parsed.data.company).text.slice(0, 80) : "";
    const key = companyKey(name).slice(0, 80);
    if (!key) return fail(400, "Enter a company name.");
    const result = await (deps.rpc ?? supabaseRpc)("request_company", {
      p_user: passed.user.id,
      p_key: key,
      p_name: name,
      p_daily_cap: DAILY_COMPANY_REQUEST_CAP,
    });
    return fromStore(result, "That is enough requests for today.");
  });
}

export const takedownSchema = z.object({
  questionId: z.string().uuid().nullable(),
  reason: z.enum(TAKEDOWN_REASONS),
  details: z.string().trim().min(10, "Say what should be removed and why.").max(4000),
  email: z.string().trim().email("Enter an email we can reply to.").max(200),
});

/** Open to people with no account: an employer must be able to complain. */
export function handleTakedown(request: Request, deps: ContributeDeps = {}) {
  return safely("questions/takedown", async () => {
    if (!isSameOrigin(request)) return fail(403, "Not allowed.");
    const address = (deps.ip ?? clientIp)(request);
    const rate = (deps.rateLimit ?? checkRateLimit)(`takedown:${address}`, { limit: 5, windowMs: 10 * 60_000 });
    if (!rate.allowed) return fail(429, TOO_FAST);
    const body: unknown = await request.json().catch(() => null);
    // A field people never see. Only a script fills it, and it is told all went well.
    if ((body as { website?: unknown } | null)?.website) return answer({ ok: true, state: "ok" }, 200);
    const parsed = takedownSchema.safeParse(body);
    if (!parsed.success) return fail(400, parsed.error.issues[0]?.message ?? "Check the form.");
    const user = await (deps.getUser ?? getSessionUser)().catch(() => null);
    const result = await (deps.rpc ?? supabaseRpc)("file_takedown", {
      p_user: user?.id ?? null,
      p_question: parsed.data.questionId,
      p_reason: parsed.data.reason,
      p_details: parsed.data.details,
      p_email: parsed.data.email,
      p_daily_cap: DAILY_TAKEDOWN_CAP,
    });
    return fromStore(result, "We already have several requests from this address. We will reply to them.");
  });
}
