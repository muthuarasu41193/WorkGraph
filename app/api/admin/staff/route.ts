import { NextResponse } from "next/server";

import { requireStaffApi } from "@/lib/access/require-staff";
import { actionResponse, FORBIDDEN_ORIGIN, isSameOrigin } from "@/lib/admin/route-helpers";
import { handleStaffAction } from "@/lib/admin/staff-actions";
import { supabaseAdminStore } from "@/lib/admin/store-supabase";
import { logRouteError } from "@/lib/security/log";

export const dynamic = "force-dynamic";

/** Add, change or remove admin and support. Founder only (checked again inside the handler). */
export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) return FORBIDDEN_ORIGIN();
    const staff = await requireStaffApi("support");
    if (!staff.ok) return staff.response;
    const body = await request.json().catch(() => null);
    const result = await handleStaffAction({ store: supabaseAdminStore }, { id: staff.user.id, role: staff.role }, body);
    return actionResponse(result);
  } catch (error) {
    logRouteError("admin/staff-action", error);
    return NextResponse.json({ ok: false, error: "Could not complete that action." }, { status: 500 });
  }
}
