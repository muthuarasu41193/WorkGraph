import { NextResponse } from "next/server";

import { requireStaffApi } from "@/lib/access/require-staff";
import { actionResponse, FORBIDDEN_ORIGIN, isSameOrigin } from "@/lib/admin/route-helpers";
import { handleAssumptionsUpdate } from "@/lib/analytics/actions";
import { supabaseAnalyticsStore } from "@/lib/analytics/store-supabase";
import { logRouteError } from "@/lib/security/log";

export const dynamic = "force-dynamic";

/** Saves the dashboard cost assumptions. Founder only (the handler checks the role again), validated, audited. */
export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) return FORBIDDEN_ORIGIN();
    const staff = await requireStaffApi("support");
    if (!staff.ok) return staff.response;
    const body = await request.json().catch(() => null);
    const result = await handleAssumptionsUpdate({ store: supabaseAnalyticsStore }, { id: staff.user.id, role: staff.role }, body);
    return actionResponse(result);
  } catch (error) {
    logRouteError("admin/analytics-assumptions", error);
    return NextResponse.json({ ok: false, error: "Could not complete that action." }, { status: 500 });
  }
}
