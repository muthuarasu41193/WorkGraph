import { cookies } from "next/headers"
import { NextResponse } from "next/server"

import { checkRateLimit } from "@/lib/hidden-opportunities/rate-limit"
import { fetchLiveJobByPublicId } from "@/lib/jobs-catalog"
import { createServerSupabaseClient } from "@/lib/supabase"

export const dynamic = "force-dynamic"

/** Someone reading through a list opens many jobs, so the allowance is generous. */
const LIMIT = { limit: 240, windowMs: 60_000 }

/** GET /api/jobs/description?id= — the text of one public listing, which the list leaves out, with its title and company. */
export async function GET(request: Request) {
  const caller = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anonymous"
  const rate = checkRateLimit(`jobs-description:${caller}`, LIMIT)
  if (!rate.allowed) {
    return NextResponse.json({ ok: false }, { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } })
  }
  const id = (new URL(request.url).searchParams.get("id") ?? "").slice(0, 200)
  const row = await fetchLiveJobByPublicId(createServerSupabaseClient(await cookies()), id)
  if (!row) return NextResponse.json({ ok: false }, { status: 404 })
  return NextResponse.json(
    { ok: true, description: row.description ?? "", title: row.title ?? "", company: row.company ?? "" },
    // The same public text for everyone, so the browser and the CDN may keep it.
    { headers: { "Cache-Control": "public, max-age=300, s-maxage=3600" } },
  )
}
