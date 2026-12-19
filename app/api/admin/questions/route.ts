import { NextResponse } from "next/server";

import { requireStaffApi } from "@/lib/access/require-staff";
import { actionResponse, FORBIDDEN_ORIGIN, isSameOrigin } from "@/lib/admin/route-helpers";
import { handleQuestionAdminAction } from "@/lib/questions/admin";
import { questionAdminStore } from "@/lib/questions/admin-store";
import { logRouteError } from "@/lib/security/log";

export const dynamic = "force-dynamic";

/** One validated, audited question bank edit. Founder and admin only (the handler checks the role again). */
export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) return FORBIDDEN_ORIGIN();
    const staff = await requireStaffApi("support");
    if (!staff.ok) return staff.response;
    const body = await request.json().catch(() => null);
    const result = await handleQuestionAdminAction(
      { store: questionAdminStore },
      { id: staff.user.id, role: staff.role },
      body,
    );
    return actionResponse(result);
  } catch (error) {
    logRouteError("admin/questions-action", error);
    return NextResponse.json({ ok: false, error: "Could not complete that action." }, { status: 500 });
  }
}
