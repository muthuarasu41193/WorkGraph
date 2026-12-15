/** Small helpers shared by the admin API routes. */
import { NextResponse } from "next/server";

import type { ActionResult } from "./store";

/** A browser POST from another site is refused. Requests without an Origin header (non-browser) pass. */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return host !== null && new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function actionResponse(result: ActionResult): NextResponse {
  if (result.ok) return NextResponse.json({ ok: true, ...result.data });
  return NextResponse.json({ ok: false, code: result.code, error: result.message }, { status: result.status });
}

export const FORBIDDEN_ORIGIN = () => NextResponse.json({ ok: false, error: "Not allowed." }, { status: 403 });
