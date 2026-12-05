import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { getSessionUser } from "@/lib/auth/session-server";
import { handleGetPreferences, handlePutPreferences, type PreferenceResult } from "@/lib/preferences/handlers";
import { createSupabasePreferenceStore, type PreferenceStore } from "@/lib/preferences/store";
import { resolveAuthenticatedUserId } from "@/lib/security/session-identity";
import { createServerSupabaseClient } from "@/lib/supabase";
import { supabaseConfigured } from "@/lib/supabase-enabled";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** The user's own client, so row level security applies. */
async function preferenceStore(): Promise<PreferenceStore | null> {
  if (!supabaseConfigured()) return null;
  return createSupabasePreferenceStore(createServerSupabaseClient(await cookies()));
}

function respond(result: PreferenceResult) {
  return NextResponse.json(result.body, { status: result.status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: Request) {
  const userId = resolveAuthenticatedUserId(await getSessionUser(request));
  return respond(await handleGetPreferences({ userId, store: await preferenceStore() }));
}

export async function PUT(request: Request) {
  const userId = resolveAuthenticatedUserId(await getSessionUser(request));
  const body: unknown = await request.json().catch(() => null);
  return respond(await handlePutPreferences({ userId, store: await preferenceStore(), body }));
}
