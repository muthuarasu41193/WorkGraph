/** POST /api/questions/match. */
import { NextResponse } from "next/server";
import { z } from "zod";

import { isSameOrigin } from "@/lib/admin/route-helpers";
import { aiBurstGuard } from "@/lib/ai/limit-response";
import { getSessionUser, type SessionUser } from "@/lib/auth/session-server";
import { logRouteError } from "@/lib/security/log";

import { JD_MAX, JD_MIN } from "./limits";
import { productionMatchDeps } from "./server";
import { questionsForJob, type MatchDeps } from "./service";

/** Room for JD_MAX characters in any script, and no more. */
const BODY_MAX_BYTES = 64_000;

const bodySchema = z.object({ jobDescription: z.string().trim().min(JD_MIN).max(JD_MAX) });

export type MatchRouteDeps = {
  getUser?: () => Promise<Pick<SessionUser, "id"> | null>;
  match?: () => MatchDeps;
};

function answer(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

/** Stops reading as soon as the body is too big, whatever the headers claim. */
async function readLimited(request: Request, max: number): Promise<string | null> {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function handleJobMatch(request: Request, deps: MatchRouteDeps = {}): Promise<NextResponse> {
  if (!isSameOrigin(request)) return answer({ ok: false, error: "Not allowed." }, 403);
  try {
    const user = await (deps.getUser ?? getSessionUser)();
    if (!user) return answer({ ok: false, error: "Sign in to get questions for a job." }, 401);
    const burst = aiBurstGuard(user.id, "question_match", "ok");
    if (burst) return burst;

    const text = await readLimited(request, BODY_MAX_BYTES);
    const body = text === null ? null : bodySchema.safeParse(parseJson(text));
    if (!body?.success) {
      return answer(
        { ok: false, error: `Paste a job description of ${JD_MIN} to ${JD_MAX.toLocaleString("en-IN")} characters.` },
        text === null ? 413 : 400,
      );
    }

    const outcome = await questionsForJob(user.id, body.data.jobDescription, (deps.match ?? productionMatchDeps)());
    if (outcome.state === "refused") {
      return answer({ ok: false, error: "Questions cannot be opened on your account right now." }, 403);
    }
    return answer({ ok: true, ...outcome.result }, 200);
  } catch (error) {
    logRouteError("questions/match", error);
    return answer({ ok: false, error: "Could not get questions. Try again shortly." }, 500);
  }
}
