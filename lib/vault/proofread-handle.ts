import { NextResponse } from "next/server";

import { getSessionUser } from "@/lib/auth/session-server";
import { checkRateLimit } from "@/lib/hidden-opportunities/rate-limit";
import { logRouteError } from "@/lib/security/log";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

import {
  guideProofreadEnabled,
  proofreadGuideText,
  PROOFREAD_DAILY_LIMIT,
  PROOFREAD_FEATURE,
  type CompleteText,
} from "./proofread";

export type ProofreadDeps = {
  enabled?: () => boolean;
  userId?: () => Promise<string | null>;
  usedToday?: (userId: string) => Promise<number>;
  complete?: CompleteText;
};

/** Counts recorded AI calls. If they cannot be counted, the limit counts as reached. */
async function usedToday(userId: string): Promise<number> {
  const admin = createSupabaseAdminClient();
  if (!admin) return PROOFREAD_DAILY_LIMIT;
  const day = new Date();
  day.setUTCHours(0, 0, 0, 0);
  const { data, error } = await admin
    .from("ai_usage")
    .select("user_id")
    .eq("user_id", userId)
    .eq("feature", PROOFREAD_FEATURE)
    .gte("created_at", day.toISOString())
    .limit(PROOFREAD_DAILY_LIMIT);
  if (error) {
    logRouteError("vault/proofread-usage", error);
    return PROOFREAD_DAILY_LIMIT;
  }
  return data?.length ?? 0;
}

const fail = (error: string, status: number) => NextResponse.json({ ok: false, error }, { status });

export async function handleProofread(request: Request, deps: ProofreadDeps = {}) {
  if (!(deps.enabled ?? guideProofreadEnabled)()) return fail("Not found", 404);
  try {
    const userId = await (deps.userId ?? (async () => (await getSessionUser())?.id ?? null))();
    if (!userId) return fail("Unauthorized", 401);
    if (
      !checkRateLimit(`proofread:${userId}`, { limit: 6, windowMs: 60_000 }).allowed ||
      (await (deps.usedToday ?? usedToday)(userId)) >= PROOFREAD_DAILY_LIMIT
    ) {
      return fail("Proofreading limit reached. Try again later.", 429);
    }
    const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
    const result = await proofreadGuideText(body?.text, userId, deps.complete);
    return result.ok ? NextResponse.json({ ok: true, text: result.text }) : fail(result.error, result.status);
  } catch (error) {
    logRouteError("vault/proofread", error);
    return fail("Could not proofread just now.", 502);
  }
}
