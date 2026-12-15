import { NextResponse } from "next/server";

import { requireStaffApi } from "@/lib/access/require-staff";
import { FORBIDDEN_ORIGIN, isSameOrigin } from "@/lib/admin/route-helpers";
import { handleAnalyticsExport } from "@/lib/analytics/actions";
import { loadAnalytics } from "@/lib/analytics/load";
import { supabaseAnalyticsStore } from "@/lib/analytics/store-supabase";
import { logRouteError } from "@/lib/security/log";

export const dynamic = "force-dynamic";

/** CSV of dashboard aggregates (no per-user rows). POST because it writes an audit entry. Founder and admin. */
export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) return FORBIDDEN_ORIGIN();
    const staff = await requireStaffApi("support");
    if (!staff.ok) return staff.response;
    const result = await handleAnalyticsExport(
      { store: supabaseAnalyticsStore, load: () => loadAnalytics() },
      { id: staff.user.id, role: staff.role },
    );
    if (!result.ok) return NextResponse.json({ ok: false, code: result.code, error: result.message }, { status: result.status });
    return new NextResponse(result.csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="workgraph-analytics-${new Date().toISOString().slice(0, 10)}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    logRouteError("admin/analytics-export", error);
    return NextResponse.json({ ok: false, error: "Could not export." }, { status: 500 });
  }
}
