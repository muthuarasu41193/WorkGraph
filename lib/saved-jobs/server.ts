import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { getSessionUser } from "../auth/session-server";
import { readLimitedJson } from "../preferences/body";
import { resolveAuthenticatedUserId } from "../security/session-identity";
import { createServerSupabaseClient } from "../supabase";
import { supabaseConfigured } from "../supabase-enabled";
import type { HandlerResult } from "./handlers";
import { createSupabaseSavedJobsStore, type SavedJobsStore } from "./store";

/** Ids are short; 200 of them with quotes fit well inside this. */
const BODY_LIMIT_BYTES = 32 * 1024;

/**
 * The user's own cookie client, so row level security applies on top of the user_id filter
 * every store query already has. Null store when Supabase is not configured.
 */
export async function savedJobsStore(): Promise<SavedJobsStore | null> {
  if (!supabaseConfigured()) return null;
  return createSupabaseSavedJobsStore(createServerSupabaseClient(await cookies()));
}

export function respond(result: HandlerResult) {
  return NextResponse.json(result.body, { status: result.status, headers: { "Cache-Control": "no-store" } });
}

export async function sessionUserId(request: Request): Promise<string | null> {
  return resolveAuthenticatedUserId(await getSessionUser(request));
}

/** Signed-out callers are refused before a body is read. */
export async function runWithBody(
  request: Request,
  run: (input: { userId: string | null; store: SavedJobsStore | null; body: unknown }) => Promise<HandlerResult>,
) {
  const userId = await sessionUserId(request);
  if (!userId) return respond(await run({ userId, store: null, body: null }));
  const read = await readLimitedJson(request, BODY_LIMIT_BYTES);
  if (!read.ok) {
    return respond({ status: read.status, body: { ok: false, error: "Send a JSON body with the job ids." } });
  }
  return respond(await run({ userId, store: await savedJobsStore(), body: read.body }));
}
