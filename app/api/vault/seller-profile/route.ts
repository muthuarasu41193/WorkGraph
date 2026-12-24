import { NextResponse } from "next/server";

import { getSessionUser } from "@/lib/auth/session-server";
import { checkRateLimit } from "@/lib/hidden-opportunities/rate-limit";
import { resolveAuthenticatedUserId } from "@/lib/security/session-identity";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { handleSaveSellerProfile } from "@/lib/vault/seller-profile-handlers";

export const dynamic = "force-dynamic";

const SAVE_LIMIT = { limit: 10, windowMs: 10 * 60 * 1000 };

export async function POST(request: Request) {
  const userId = resolveAuthenticatedUserId(await getSessionUser(request));
  const result = await handleSaveSellerProfile({
    userId,
    body: await request.json().catch(() => null),
    db: createSupabaseAdminClient(),
    rateLimit: (key) => checkRateLimit(key, SAVE_LIMIT),
  });
  return NextResponse.json(result.body, { status: result.status, headers: { "Cache-Control": "no-store" } });
}
