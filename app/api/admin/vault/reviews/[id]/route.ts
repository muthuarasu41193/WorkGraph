import { NextResponse } from "next/server";

import { requireStaffApi } from "@/lib/access/require-staff";
import { logRouteError } from "@/lib/security/log";
import { VaultApiError, adminHideVaultReview } from "@/lib/vault-server";
import { vaultAdminHideReviewSchema } from "@/lib/validation/vault";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

/** Admin hide/unhide a review. Non-admins receive 404. */
export async function PATCH(request: Request, context: RouteContext) {
  try {
    const staff = await requireStaffApi("admin");
    if (!staff.ok) return staff.response;
    const { user } = staff;

    const { id } = await context.params;
    const json = await request.json().catch(() => null);
    const parsed = vaultAdminHideReviewSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: "Invalid hide payload." }, { status: 400 });
    }

    const review = await adminHideVaultReview({
      reviewId: id,
      hidden: parsed.data.hidden,
      actorUserId: user.id,
    });

    return NextResponse.json({ ok: true, review });
  } catch (err) {
    if (err instanceof VaultApiError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    }
    logRouteError("vault/admin-review", err);
    return NextResponse.json({ ok: false, error: "Could not update review." }, { status: 500 });
  }
}
