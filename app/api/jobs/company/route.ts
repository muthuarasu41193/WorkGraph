import { cookies } from "next/headers"
import { NextResponse } from "next/server"

import { checkRateLimit, clientIp } from "@/lib/hidden-opportunities/rate-limit"
import { loadCompanyInfo } from "@/lib/jobs-search/company"
import { companyKey } from "@/lib/jobs-search/filters"
import { createServerSupabaseClient } from "@/lib/supabase"

export const dynamic = "force-dynamic"

/** GET /api/jobs/company?key=&job= — stored facts about one company and its other open roles. All public. */
export async function GET(request: Request) {
  const rate = checkRateLimit(`jobs-company:${clientIp(request)}`, { limit: 60, windowMs: 60_000 })
  if (!rate.allowed) {
    return NextResponse.json({ ok: false }, { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } })
  }
  const params = new URL(request.url).searchParams
  const key = companyKey((params.get("key") ?? "").slice(0, 200))
  if (!key) return NextResponse.json({ ok: false }, { status: 400 })
  const info = await loadCompanyInfo(createServerSupabaseClient(await cookies()), key, (params.get("job") ?? "").slice(0, 200))
  return NextResponse.json({ ok: true, ...info }, { headers: { "Cache-Control": "public, max-age=300, s-maxage=3600" } })
}
