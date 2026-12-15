/**
 * POST /api/match. Session first, then the per-user rate limit, then the body.
 * The resume is read from the user's own document, never from the request.
 */
import { NextResponse } from "next/server";

import { requireCoverLetterSession, type CoverLetterSession } from "../cover-letters/session";
import { checkRateLimit } from "../hidden-opportunities/rate-limit";
import { readLimitedJson } from "../preferences/body";
import { logRouteError } from "../security/log";
import { canUse, type Entitlement } from "../subscription/entitlements";
import { runWithAiContext } from "../ai/context";
import { recordUsage } from "../subscription/usage";
import { loadTailoringJob, type JobLoadResult } from "../tailoring/handle";
import { validationErrorFromZod } from "../validation/errors";
import { MATCH_BODY_LIMIT_BYTES, matchRequestSchema } from "./body";
import { ModelOutputError, groqComplete, type Complete } from "./complete";
import { runMatch, type MatchDeps, type MatchInput, type MatchOutcome } from "./service";
import { createSupabaseMatchStore, type MatchStore } from "./store";
import { DISCLAIMER } from "./types";

type OkSession = Extract<CoverLetterSession, { ok: true }>;

export type MatchDependencies = {
  requireSession: (request: Request) => Promise<CoverLetterSession>;
  rateLimit: typeof checkRateLimit;
  loadJob: (session: OkSession, jobId: string) => Promise<JobLoadResult>;
  makeStore: (session: OkSession) => MatchStore;
  complete: Complete;
  canUseFeature: (userId: string) => Promise<Entitlement>;
  record: (userId: string) => Promise<void>;
  run: (input: MatchInput, deps: MatchDeps) => Promise<MatchOutcome>;
};

const ROUTE = "api/match";
const RATE_LIMIT = 10;
const RATE_WINDOW_MS = 60_000;

const PRIVACY =
  "Checking sends the lines of your resume (not your name, email or phone) and this job text to Groq, the AI processor WorkGraph already uses. The result is saved to your account so a repeat check is free. You can delete it from Settings.";

const MESSAGES = {
  notFound: "We could not find that resume.",
  notAPosting: "That does not look like a job posting. Paste the full job description.",
  emptyResume: "Your resume has no content to compare yet. Add experience or skills first.",
  unavailable: "Resume match is not available right now. Please try again.",
  modelFailed: "Could not check your resume against this job right now. Please try again.",
  failed: "Could not check your resume against this job right now. Please try again.",
} as const;

const NO_STORE = { "Cache-Control": "no-store" };

function json(body: Record<string, unknown>, status: number, headers: Record<string, string> = {}) {
  return NextResponse.json(body, { status, headers: { ...NO_STORE, ...headers } });
}

function limitResponse(decision: Entitlement) {
  if (decision.reason === "limit_reached") {
    return json(
      { error: "limit_reached", used: decision.used, limit: decision.limit, resetsAt: decision.resetsAt, upgradeUrl: "/pricing" },
      402,
    );
  }
  return json({ error: MESSAGES.unavailable }, 503);
}

function outcomeResponse(outcome: MatchOutcome) {
  switch (outcome.kind) {
    case "ok":
      return json({ ok: true, cached: outcome.cached, report: outcome.report, disclaimer: DISCLAIMER, privacy: PRIVACY }, 200);
    case "not_found":
      return json({ error: MESSAGES.notFound }, 404);
    case "not_a_posting":
      return json({ error: MESSAGES.notAPosting }, 422);
    case "empty_resume":
      return json({ error: MESSAGES.emptyResume }, 422);
    case "limit":
      return limitResponse(outcome.entitlement);
  }
}

export async function handleMatchRequest(
  request: Request,
  overrides: Partial<MatchDependencies> = {},
): Promise<NextResponse> {
  const requireSession = overrides.requireSession ?? requireCoverLetterSession;
  const rateLimit = overrides.rateLimit ?? checkRateLimit;
  const loadJob = overrides.loadJob ?? ((session, jobId) => loadTailoringJob(session, jobId));
  const makeStore = overrides.makeStore ?? ((session) => createSupabaseMatchStore(session.supabase));
  const run = overrides.run ?? runMatch;

  try {
    const auth = await requireSession(request);
    if (!auth.ok) return auth.response;

    const rate = rateLimit(`match:${auth.userId}`, { limit: RATE_LIMIT, windowMs: RATE_WINDOW_MS });
    if (!rate.allowed) {
      return json({ error: "Too many checks. Wait a minute and try again." }, 429, {
        "Retry-After": String(rate.retryAfterSec),
      });
    }

    const read = await readLimitedJson(request, MATCH_BODY_LIMIT_BYTES);
    if (!read.ok) return json({ error: "Send a JSON body with the resume id and the job." }, read.status);
    const parsed = matchRequestSchema.safeParse(read.body);
    if (!parsed.success) return json({ error: validationErrorFromZod(parsed.error).message }, 400);

    let job: MatchInput["job"];
    if (parsed.data.jobId !== undefined) {
      const loaded = await loadJob(auth, parsed.data.jobId);
      if (!loaded.ok) return json({ error: loaded.error }, loaded.status);
      job = { kind: "catalog", jobId: loaded.jobId, text: loaded.description };
    } else {
      job = { kind: "pasted", text: parsed.data.jobText ?? "" };
    }

    const outcome = await runWithAiContext({ userId: auth.userId, feature: "resume_report" }, () =>
      run(
        { userId: auth.userId, documentId: parsed.data.documentId, job },
        {
          store: makeStore(auth),
          complete: overrides.complete ?? groqComplete,
          canUse: () => (overrides.canUseFeature ?? ((userId) => canUse(userId, "resume_report")))(auth.userId),
          record: () => (overrides.record ?? ((userId) => recordUsage(userId, "resume_report")))(auth.userId),
        },
      ),
    );
    return outcomeResponse(outcome);
  } catch (error) {
    logRouteError(ROUTE, error);
    if (error instanceof ModelOutputError) return json({ error: MESSAGES.modelFailed }, 502);
    return json({ error: MESSAGES.failed }, 500);
  }
}
