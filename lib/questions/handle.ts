/** GET and POST /api/questions/[id]. The text of a locked question is never in a response. */
import { NextResponse } from "next/server";

import { isSameOrigin } from "@/lib/admin/route-helpers";
import { getSessionUser, type SessionUser } from "@/lib/auth/session-server";
import { checkRateLimit } from "@/lib/hidden-opportunities/rate-limit";
import { logRouteError } from "@/lib/security/log";

import { unlockQuestion, viewQuestion, type QuestionAccessDeps, type QuestionView } from "./access";
import { supabaseQuestionAccessDb } from "./server";

export const QUESTION_RATE_LIMIT = 60;
export const QUESTION_RATE_WINDOW_MS = 60_000;

export type QuestionRouteDeps = Partial<QuestionAccessDeps> & {
  getUser?: () => Promise<Pick<SessionUser, "id"> | null>;
  rateLimit?: typeof checkRateLimit;
};

const STATUS: Record<QuestionView["state"], number> = {
  open: 200,
  locked: 200,
  limit: 402,
  not_found: 404,
  refused: 403,
};

function answer(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

async function handle(
  questionId: string,
  action: typeof viewQuestion,
  deps: QuestionRouteDeps,
): Promise<NextResponse> {
  try {
    const user = await (deps.getUser ?? getSessionUser)();
    if (!user) return answer({ ok: false, error: "Sign in to open this question." }, 401);
    const rate = (deps.rateLimit ?? checkRateLimit)(`question:${user.id}`, {
      limit: QUESTION_RATE_LIMIT,
      windowMs: QUESTION_RATE_WINDOW_MS,
    });
    if (!rate.allowed) return answer({ ok: false, error: "Too many requests. Wait a minute and try again." }, 429);

    const view = await action(user.id, questionId, {
      db: deps.db ?? supabaseQuestionAccessDb,
      entitlement: deps.entitlement,
    });
    return answer({ ok: view.state === "open" || view.state === "locked", ...view }, STATUS[view.state]);
  } catch (error) {
    logRouteError("questions/api", error);
    return answer({ ok: false, error: "Could not load this question. Try again shortly." }, 500);
  }
}

export function handleQuestionView(questionId: string, deps: QuestionRouteDeps = {}) {
  return handle(questionId, viewQuestion, deps);
}

export function handleQuestionUnlock(request: Request, questionId: string, deps: QuestionRouteDeps = {}) {
  if (!isSameOrigin(request)) return Promise.resolve(answer({ ok: false, error: "Not allowed." }, 403));
  return handle(questionId, unlockQuestion, deps);
}
