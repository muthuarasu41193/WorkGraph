/**
 * Adds one page view to the daily totals. Public and unauthenticated by design: it stores a page type, the
 * referring site or campaign tag and counts, nothing about the visitor. Always answers 204 so a failure never affects the page.
 */
import { NextResponse } from "next/server";

import { checkRateLimit, clientIp } from "@/lib/hidden-opportunities/rate-limit";
import { logErrorCode } from "@/lib/security/log";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { isBot, visitPath } from "@/lib/visits/path";
import { visitSource } from "@/lib/visits/source";

const done = () => new NextResponse(null, { status: 204 });

export async function POST(request: Request): Promise<NextResponse> {
  if (isBot(request.headers.get("user-agent"))) return done();
  if (request.headers.get("sec-fetch-site") !== "same-origin") return done();
  // The address is held in memory for a minute to stop floods; it is never stored.
  if (!checkRateLimit(`visit:${clientIp(request)}`, { limit: 60, windowMs: 60_000 }).allowed) return done();
  const body = (await request.json().catch(() => null)) as
    | { path?: unknown; entry?: unknown; referrer?: unknown; tag?: unknown }
    | null;
  const path = visitPath(body?.path);
  const admin = createSupabaseAdminClient();
  if (!path || !admin) return done();
  const { error } = await admin.rpc("record_visit", { p_path: path, p_entry: body?.entry === true });
  if (error) logErrorCode("visit", "metrics_record_failed");
  const source = body?.entry === true ? visitSource(body.referrer, body.tag) : null;
  if (source) {
    const { error: sourceError } = await admin.rpc("record_visit_source", { p_source: source });
    if (sourceError) logErrorCode("visit", "metrics_record_failed");
  }
  return done();
}
