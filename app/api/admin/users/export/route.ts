import { NextResponse } from "next/server";

import { requireStaffApi } from "@/lib/access/require-staff";
import { handleUserExport } from "@/lib/admin/export";
import { listUsersForExport } from "@/lib/admin/read-users";
import { FORBIDDEN_ORIGIN, isSameOrigin } from "@/lib/admin/route-helpers";
import { supabaseAdminStore } from "@/lib/admin/store-supabase";
import { logRouteError } from "@/lib/security/log";

export const dynamic = "force-dynamic";

/** CSV of user metadata for the current filters. POST because it writes an audit entry. */
export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) return FORBIDDEN_ORIGIN();
    const staff = await requireStaffApi("support");
    if (!staff.ok) return staff.response;
    const form = await request.formData().catch(() => null);
    const params: Record<string, string> = {};
    form?.forEach((value, key) => {
      if (typeof value === "string") params[key] = value;
    });
    const result = await handleUserExport(
      { store: supabaseAdminStore, list: (query, max) => listUsersForExport(query, max) },
      { id: staff.user.id, role: staff.role },
      params,
    );
    if (!result.ok) return NextResponse.json({ ok: false, code: result.code, error: result.message }, { status: result.status });
    return new NextResponse(result.csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="workgraph-users-${new Date().toISOString().slice(0, 10)}.csv"`,
        "Cache-Control": "no-store",
        "X-Export-Truncated": result.truncated ? "true" : "false",
      },
    });
  } catch (error) {
    logRouteError("admin/user-export", error);
    return NextResponse.json({ ok: false, error: "Could not export users." }, { status: 500 });
  }
}
