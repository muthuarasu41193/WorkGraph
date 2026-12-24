import { NextResponse } from "next/server";

import { requireStaffApi } from "@/lib/access/require-staff";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { handleRecordPayout } from "@/lib/vault/payout-handlers";
import { payoutsEnabled } from "@/lib/vault/payouts";

export const dynamic = "force-dynamic";

/** Records a payout that was already made by hand. Non-staff receive 404. */
export async function POST(request: Request) {
  const staff = await requireStaffApi("admin");
  if (!staff.ok) return staff.response;

  const result = await handleRecordPayout({
    open: payoutsEnabled(),
    actorId: staff.user.id,
    body: await request.json().catch(() => null),
    db: createSupabaseAdminClient(),
  });
  return NextResponse.json(result.body, { status: result.status });
}
