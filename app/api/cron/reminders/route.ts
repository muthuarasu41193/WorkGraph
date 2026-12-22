import { NextResponse } from "next/server";

import { cronAuthorized, runReminders } from "@/lib/growth/reminder-handle";
import { logRouteError } from "@/lib/security/log";

export const dynamic = "force-dynamic";

/** Daily, from the Vercel schedule with CRON_SECRET. Does nothing unless REMINDER_EMAILS_ENABLED=true. */
export async function GET(request: Request) {
  if (!cronAuthorized(request)) return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json({ ok: true, ...(await runReminders()) });
  } catch (error) {
    logRouteError("cron/reminders", error);
    return NextResponse.json({ ok: false, message: "Run failed" }, { status: 500 });
  }
}
