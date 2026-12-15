/**
 * POST /api/jobs/ask. Session first, then the per-user limits, then the body.
 * The posting is read from the database, never from the request.
 */
import { NextResponse } from "next/server"
import { z } from "zod"

import { requireCoverLetterSession, type CoverLetterSession } from "../cover-letters/session"
import { groqCompletionSettings } from "../groq"
import { runWithAiContext } from "../ai/context"
import { trackedChatCompletion } from "../ai/track"
import { checkRateLimit } from "../hidden-opportunities/rate-limit"
import { readLimitedJson } from "../preferences/body"
import { logRouteError } from "../security/log"
import { loadTailoringJob, type JobLoadResult } from "../tailoring/handle"
import { QUESTION_MAX, QUESTION_MIN } from "./limits"
import { ASK_SYSTEM, buildAskUser } from "./prompt"

type OkSession = Extract<CoverLetterSession, { ok: true }>

export type AskDependencies = {
  requireSession: (request: Request) => Promise<CoverLetterSession>
  rateLimit: typeof checkRateLimit
  loadJob: (session: OkSession, jobId: string) => Promise<JobLoadResult>
  answer: (args: { system: string; user: string }) => Promise<string>
}

/** Held in memory per server instance: they slow abuse down, they are not an exact quota. */
const PER_MINUTE = { limit: 6, windowMs: 60_000 }
const PER_DAY = { limit: 40, windowMs: 86_400_000 }
const BODY_LIMIT_BYTES = 4_000
const ANSWER_MAX = 2_000

const bodySchema = z.object({
  jobId: z.string().trim().min(1).max(200),
  question: z.string().trim().min(QUESTION_MIN).max(QUESTION_MAX),
})

async function groqAnswer({ system, user }: { system: string; user: string }): Promise<string> {
  const response = await trackedChatCompletion({
    ...groqCompletionSettings(900),
    temperature: 0,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  })
  return response.choices[0]?.message?.content ?? ""
}

function json(body: Record<string, unknown>, status: number, headers: Record<string, string> = {}) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } })
}

export async function handleAskRequest(request: Request, overrides: Partial<AskDependencies> = {}): Promise<NextResponse> {
  const deps: AskDependencies = {
    requireSession: requireCoverLetterSession,
    rateLimit: checkRateLimit,
    loadJob: (session, jobId) => loadTailoringJob(session, jobId),
    answer: groqAnswer,
    ...overrides,
  }
  try {
    const auth = await deps.requireSession(request)
    if (!auth.ok) return auth.response

    for (const [name, window] of [["minute", PER_MINUTE], ["day", PER_DAY]] as const) {
      const rate = deps.rateLimit(`job-ask:${name}:${auth.userId}`, window)
      if (!rate.allowed) {
        const error = name === "day" ? "You have reached today's limit for questions." : "Too many questions. Wait a minute and try again."
        return json({ error }, 429, { "Retry-After": String(rate.retryAfterSec) })
      }
    }

    const read = await readLimitedJson(request, BODY_LIMIT_BYTES)
    const parsed = read.ok ? bodySchema.safeParse(read.body) : null
    if (!parsed?.success) return json({ error: `Ask a question of ${QUESTION_MIN} to ${QUESTION_MAX} characters.` }, 400)

    const job = await deps.loadJob(auth, parsed.data.jobId)
    if (!job.ok) return json({ error: job.error }, job.status)
    if (!job.description) return json({ error: "No description is stored for this job, so there is nothing to answer from." }, 422)

    const answer = (
      await runWithAiContext({ userId: auth.userId, feature: "job_ask" }, () =>
        deps.answer({ system: ASK_SYSTEM, user: buildAskUser(job, parsed.data.question) }),
      )
    ).trim()
    if (!answer) return json({ error: "Could not answer that right now." }, 502)
    return json({ ok: true, answer: answer.slice(0, ANSWER_MAX) }, 200)
  } catch (error) {
    logRouteError("api/jobs/ask", error)
    return json({ error: "Could not answer that right now. Please try again." }, 502)
  }
}
