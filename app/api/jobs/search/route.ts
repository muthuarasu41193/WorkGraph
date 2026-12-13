import { NextResponse } from "next/server"

import { getSessionUser } from "@/lib/auth/session-server"
import { checkRateLimit } from "@/lib/hidden-opportunities/rate-limit"
import { parseFilters } from "@/lib/jobs-search/filters"
import { loadApplications, loadViewer, searchForViewer } from "@/lib/jobs-search/for-viewer"
import { resolveAuthenticatedUserId } from "@/lib/security/session-identity"

export const dynamic = "force-dynamic"

/** Typing and ticking boxes both search, so the allowance is generous. */
const LIMIT = { limit: 120, windowMs: 60_000 }

const MESSAGES = {
  not_ready: "Job search is being updated. Try again in a few minutes.",
  failed: "Jobs could not be loaded. Try again.",
} as const

/** GET /api/jobs/search?q=&mode=remote&country=IN — every filter the jobs page offers. */
export async function GET(request: Request) {
  const userId = resolveAuthenticatedUserId(await getSessionUser(request))
  const caller = userId ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anonymous"
  const headers = { "Cache-Control": "private, no-store" }
  const rate = checkRateLimit(`jobs-search:${caller}`, LIMIT)
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many searches in a minute. Wait a moment and try again." },
      { status: 429, headers: { ...headers, "Retry-After": String(rate.retryAfterSec) } },
    )
  }
  const filters = parseFilters(new URL(request.url).searchParams)
  const [viewer, applications] = await Promise.all([
    loadViewer(userId),
    filters.hideApplied ? loadApplications(userId) : [],
  ])
  const result = await searchForViewer(filters, viewer, applications)
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: MESSAGES[result.reason] }, { status: 503, headers })
  }
  return NextResponse.json(result, { headers })
}
