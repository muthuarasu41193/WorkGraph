/** The POST routes under /api/vault/ai. */
import { NextResponse } from "next/server";
import { z } from "zod";

import { isSameOrigin } from "@/lib/admin/route-helpers";
import { aiBurstGuard } from "@/lib/ai/limit-response";
import { getSessionUser, type SessionUser } from "@/lib/auth/session-server";
import { isMissingRelationError } from "@/lib/db/missing-relation";
import { logRouteError } from "@/lib/security/log";
import { recordEvent } from "@/lib/metrics/record";

import { answerField, coach, coachSchema, feedback, targetSchema, type Limited } from "./ai";
import { answerMock, mockSettingsSchema, startMock, type MockDeps } from "./ai-mock";
import type { PrepTarget } from "./prep";

/** Comfortably above the longest allowed answer in any script. */
const MAX_BODY_BYTES = 32_000;

export type AiRouteDeps = {
  getUser?: () => Promise<Pick<SessionUser, "id"> | null>;
  enabled?: () => Promise<boolean>;
  ai?: MockDeps;
  /** False when the use is not this person's. */
  rate?: (userId: string, useId: string, useful: boolean) => Promise<boolean>;
  track?: typeof recordEvent;
};

const NOT_SET_UP = "AI practice is not switched on yet.";
const BAD_REQUEST = "That request is not valid.";
const FAILED = "Could not get a reply. Try again. This attempt counted toward your limit.";

function reply(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

const fail = (error: string, status: number) => reply({ ok: false, error }, status);

function limited({ limit, free }: Limited) {
  const error = free
    ? `You have used your ${limit} free AI practice uses for this month.`
    : `You have reached the fair-use limit of ${limit} AI practice uses for this month.`;
  return reply({ ok: false, error, upgrade: free }, 402);
}

const DAILY = "You have reached today's AI limit. It resets at midnight UTC.";
const UNCOUNTED = "Could not check your account just now. Try again shortly.";

const capped = (state: "daily" | "unavailable") => (state === "daily" ? fail(DAILY, 429) : fail(UNCOUNTED, 503));

const CLOSED: Record<"locked" | "refused" | "not_found", [error: string, status: number]> = {
  locked: ["Open this question first.", 403],
  refused: ["AI practice is not available for this question or account.", 403],
  not_found: ["Question not found.", 404],
};

/** The checks every route shares, then the work. */
async function handle<Body>(
  request: Request,
  schema: z.ZodType<Body>,
  invalid: string,
  deps: AiRouteDeps,
  work: (userId: string, body: Body, ai: () => Promise<MockDeps>) => Promise<NextResponse>,
  burstKey = "vault_ai",
): Promise<NextResponse> {
  if (!isSameOrigin(request)) return fail("Not allowed.", 403);
  try {
    const user = await (deps.getUser ?? getSessionUser)();
    if (!user) return fail("Sign in to practise with AI.", 401);
    const enabled = deps.enabled ?? (async () => (await import("./ai-server")).vaultAiAvailable());
    if (!(await enabled())) return fail(NOT_SET_UP, 503);
    const length = Number(request.headers.get("content-length") ?? 0);
    const burst = aiBurstGuard(user.id, burstKey, "ok");
    if (burst) return burst;
    if (length > MAX_BODY_BYTES) return fail("That is too long.", 413);
    const body = schema.safeParse(await request.json().catch(() => null));
    if (!body.success) return fail(invalid, 400);
    const ai = async () => deps.ai ?? (await import("./ai-server")).productionAiDeps();
    return await work(user.id, body.data, ai);
  } catch (error) {
    if (isMissingRelationError(error)) return fail(NOT_SET_UP, 503);
    logRouteError("vault/ai", error);
    return fail("Could not do that. Try again shortly.", 500);
  }
}

const ANSWER_HELP = "Write between 20 and 4000 characters.";

export function handleAiFeedback(request: Request, deps: AiRouteDeps = {}) {
  const schema = z.object({ target: targetSchema, answer: answerField });
  return handle(request, schema, ANSWER_HELP, deps, async (userId, body, ai) => {
    const result = await feedback(userId, body.target as PrepTarget, body.answer, await ai());
    if (result.state === "ok") {
      await (deps.track ?? recordEvent)("vault_question_practised", userId, { kind: body.target.kind, via: "feedback" });
      return reply({ ok: true, feedback: result.feedback, useId: result.useId }, 200);
    }
    if (result.state === "limit") return limited(result);
    if (result.state === "daily" || result.state === "unavailable") return capped(result.state);
    if (result.state === "failed") return fail(FAILED, 502);
    return fail(...CLOSED[result.state]);
  });
}

export function handleAiCoach(request: Request, deps: AiRouteDeps = {}) {
  const schema = z.object({ target: targetSchema }).and(coachSchema);
  return handle(request, schema, BAD_REQUEST, deps, async (userId, { target, action, ask }, ai) => {
    const result = await coach(userId, target as PrepTarget, { action, ask }, await ai());
    if (result.state === "ok") return reply({ ok: true, text: result.text, useId: result.useId }, 200);
    if (result.state === "limit") return limited(result);
    if (result.state === "daily" || result.state === "unavailable") return capped(result.state);
    if (result.state === "failed") return fail(FAILED, 502);
    return fail(...CLOSED[result.state]);
  });
}

export function handleMockStart(request: Request, deps: AiRouteDeps = {}) {
  return handle(request, mockSettingsSchema, BAD_REQUEST, deps, async (userId, settings, ai) => {
    const result = await startMock(userId, settings, await ai());
    if (result.state === "ok") return reply({ ok: true, id: result.id }, 200);
    if (result.state === "limit") return limited(result);
    if (result.state === "daily" || result.state === "unavailable") return capped(result.state);
    if (result.state === "refused") return fail(...CLOSED.refused);
    return fail("No question you can open matches those choices. Widen them, or open more questions first.", 422);
  });
}

const answerBody = z.union([
  z.object({ position: z.number().int().min(0).max(20), answer: answerField }),
  z.object({ position: z.number().int().min(0).max(20), skip: z.literal(true) }),
]);

export function handleMockAnswer(request: Request, sessionId: string, deps: AiRouteDeps = {}) {
  return handle(request, answerBody, ANSWER_HELP, deps, async (userId, body, ai) => {
    if (!z.string().uuid().safeParse(sessionId).success) return fail("Interview not found.", 404);
    const answer = "answer" in body ? body.answer : null;
    const result = await answerMock(userId, sessionId, body.position, answer, await ai());
    switch (result.state) {
      case "ok":
        {
          const track = deps.track ?? recordEvent;
          if (result.feedback) await track("vault_question_practised", userId, { via: "mock" });
          if (result.finished) await track("vault_mock_completed", userId, { total: result.finished.total });
        }
        return reply({ ok: true, feedback: result.feedback }, 200);
      case "not_found":
        return fail("Interview not found.", 404);
      case "unavailable":
      case "daily":
        return capped(result.state);
      case "out_of_turn":
        return fail("This question is already being answered. Reload the page.", 409);
      case "locked":
        return fail("You can no longer open this question. Skip it to continue.", 403);
      case "refused":
        return fail("This question cannot be evaluated. Skip it to continue.", 403);
      default:
        return fail("Could not evaluate that answer. Continue with the next question.", 502);
    }
  });
}

export function handleAiRating(request: Request, deps: AiRouteDeps = {}) {
  const schema = z.object({ useId: z.string().uuid(), useful: z.boolean() });
  return handle(request, schema, BAD_REQUEST, deps, async (userId, { useId, useful }) => {
    const rate = deps.rate ?? (await import("./ai-server")).rateAiUse;
    if (!(await rate(userId, useId, useful))) return fail("Not found.", 404);
    await (deps.track ?? recordEvent)("vault_rating", userId, { subject: "ai", useful });
    return reply({ ok: true }, 200);
  }, "vault_ai_rating");
}
