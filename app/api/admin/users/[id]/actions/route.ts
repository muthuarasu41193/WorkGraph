import { NextResponse } from "next/server";

import { requireStaffApi } from "@/lib/access/require-staff";
import { actionResponse, FORBIDDEN_ORIGIN, isSameOrigin } from "@/lib/admin/route-helpers";
import { supabaseAdminStore } from "@/lib/admin/store-supabase";
import { handleUserAction } from "@/lib/admin/user-actions";
import { logRouteError } from "@/lib/security/log";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

/** One validated, audited write on one user. The target comes from the URL, never the body. */
export async function POST(request: Request, context: RouteContext) {
  try {
    if (!isSameOrigin(request)) return FORBIDDEN_ORIGIN();
    const staff = await requireStaffApi("support");
    if (!staff.ok) return staff.response;
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const result = await handleUserAction({ store: supabaseAdminStore }, { id: staff.user.id, role: staff.role }, id, body);
    return actionResponse(result);
  } catch (error) {
    logRouteError("admin/user-action", error);
    return NextResponse.json({ ok: false, error: "Could not complete that action." }, { status: 500 });
  }
}
