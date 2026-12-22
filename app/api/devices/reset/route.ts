import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { isSameOrigin } from "@/lib/admin/route-helpers";
import { getSessionUser } from "@/lib/auth/session-server";
import { DEVICE_COOKIE } from "@/lib/growth/device-cookie";
import { forgetOtherDevices } from "@/lib/growth/devices";
import { deviceLimitsEnabled } from "@/lib/growth/flags";
import { checkRateLimit } from "@/lib/hidden-opportunities/rate-limit";
import { logRouteError } from "@/lib/security/log";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store" };

/** "Sign out other browsers": forgets the other browsers of this account. This browser is kept. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ ok: false, error: "Not allowed." }, { status: 403, headers });
  if (!deviceLimitsEnabled()) return NextResponse.json({ ok: false, error: "Not available." }, { status: 404, headers });
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ ok: false, error: "Sign in first." }, { status: 401, headers });
    if (!checkRateLimit(`devices-reset:${user.id}`, { limit: 3, windowMs: 3_600_000 }).allowed) {
      return NextResponse.json({ ok: false, error: "Too many requests. Try again in an hour." }, { status: 429, headers });
    }
    const removed = await forgetOtherDevices(user.id, (await cookies()).get(DEVICE_COOKIE)?.value);
    return NextResponse.json({ ok: true, removed }, { headers });
  } catch (error) {
    logRouteError("devices/reset", error);
    return NextResponse.json({ ok: false, error: "Could not do that. Try again shortly." }, { status: 500, headers });
  }
}
