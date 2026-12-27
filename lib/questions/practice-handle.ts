/** POST /api/questions/[id]/feedback. */
import { NextResponse } from "next/server";

import { isSameOrigin } from "@/lib/admin/route-helpers";
import { aiBurstGuard } from "@/lib/ai/limit-response";
import { getSessionUser, type SessionUser } from "@/lib/auth/session-server";
import { isMissingRelationError } from "@/lib/db/missing-relation";
import { logRouteError } from "@/lib/security/log";

import { ANSWER_MAX, ANSWER_MIN, answerSchema, practiceFeedback, type FeedbackResult, type PracticeDeps } from "./practice";
import { recordEvent } from "@/lib/metrics/record";
import { productionPracticeDeps } from "./practice-server";

/** Comfortably above the longest allowed answer in any script. */
const MAX_BODY_BYTES = 32_000;

export type PracticeRouteDeps = {
  getUser?: () => Promise<Pick<SessionUser, "id"> | null>;
  practice?: PracticeDeps;
  track?: typeof recordEvent;
};

function answer(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

function reply(result: FeedbackResult): NextResponse {
  switch (result.state) {
    case "ok":
      return answer({ ok: true, feedback: result.feedback }, 200);
    case "limit":
      return answer(
        {
          ok: false,
          error:
            result.source === "free"
              ? `You have used your ${result.limit} free feedbacks for this month.`
              : `You have reached the fair-use limit of ${result.limit} feedbacks for now.`,
          upgrade: result.source === "free",
        },
        402,
      );
    case "locked":
      return answer({ ok: false, error: "Open this question first." }, 403);
    case "refused":
      return answer({ ok: false, error: "Feedback is not available on your account right now." }, 403);
    case "not_found":
      return answer({ ok: false, error: "Question not found." }, 404);
    default:
      return answer({ ok: false, error: "Could not write feedback. Try again. This attempt counted toward your limit." }, 502);
  }
}

export async function handlePracticeFeedback(
  request: Request,
  questionId: string,
  deps: PracticeRouteDeps = {},
): Promise<NextResponse> {
  if (!isSameOrigin(request)) return answer({ ok: false, error: "Not allowed." }, 403);
  try {
    const user = await (deps.getUser ?? getSessionUser)();
    if (!user) return answer({ ok: false, error: "Sign in to get feedback." }, 401);
    const burst = aiBurstGuard(user.id, "practice_feedback", "ok");
    if (burst) return burst;

    if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
      return answer({ ok: false, error: `Write between ${ANSWER_MIN} and ${ANSWER_MAX} characters.` }, 413);
    }
    const body = answerSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) {
      return answer({ ok: false, error: `Write between ${ANSWER_MIN} and ${ANSWER_MAX} characters.` }, 400);
    }
    const result = await practiceFeedback(user.id, questionId, body.data.answer, deps.practice ?? productionPracticeDeps());
    if (result.state === "ok") {
      await (deps.track ?? recordEvent)("vault_question_practised", user.id, { kind: "bank", via: "feedback" });
    }
    return reply(result);
  } catch (error) {
    if (isMissingRelationError(error)) return answer({ ok: false, error: "Feedback is not set up yet." }, 503);
    logRouteError("questions/feedback", error);
    return answer({ ok: false, error: "Could not write feedback. Try again shortly." }, 500);
  }
}
