import { NextResponse } from "next/server";

import { requireStaffApi } from "@/lib/access/require-staff";
import { handleFeatureAction } from "@/lib/admin/catalog-actions";
import { supabaseCatalogStore } from "@/lib/admin/catalog-store-supabase";
import { actionResponse, FORBIDDEN_ORIGIN, isSameOrigin } from "@/lib/admin/route-helpers";
import { invalidateCatalog } from "@/lib/plans/catalog";
import { logRouteError } from "@/lib/security/log";

export const dynamic = "force-dynamic";

/** One validated, audited features edit. Founder and admin only (the handler checks the role again). */
export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) return FORBIDDEN_ORIGIN();
    const staff = await requireStaffApi("support");
    if (!staff.ok) return staff.response;
    const body = await request.json().catch(() => null);
    const result = await handleFeatureAction(
      { store: supabaseCatalogStore, onChanged: invalidateCatalog },
      { id: staff.user.id, role: staff.role },
      body,
    );
    return actionResponse(result);
  } catch (error) {
    logRouteError("admin/features-action", error);
    return NextResponse.json({ ok: false, error: "Could not complete that action." }, { status: 500 });
  }
}
