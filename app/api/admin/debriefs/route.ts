import { NextResponse } from "next/server";

import { requireStaffApi } from "@/lib/access/require-staff";
import { actionResponse, FORBIDDEN_ORIGIN, isSameOrigin } from "@/lib/admin/route-helpers";
import { handleReviewAction } from "@/lib/questions/review";
import { reviewStore } from "@/lib/questions/review-store";
import { logRouteError } from "@/lib/security/log";

export const dynamic = "force-dynamic";

/** One validated, audited decision on a contribution. Founder and admin only. */
export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) return FORBIDDEN_ORIGIN();
    const staff = await requireStaffApi("admin");
    if (!staff.ok) return staff.response;
    const body = await request.json().catch(() => null);
    const result = await handleReviewAction({ store: reviewStore }, { id: staff.user.id, role: staff.role }, body);
    return actionResponse(result);
  } catch (error) {
    logRouteError("admin/debriefs-action", error);
    return NextResponse.json({ ok: false, error: "Could not complete that action." }, { status: 500 });
  }
}
