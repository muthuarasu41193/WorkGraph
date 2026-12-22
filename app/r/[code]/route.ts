import { NextResponse } from "next/server";

import { CODE_PATTERN, REFERRAL_COOKIE, REFERRAL_COOKIE_DAYS } from "@/lib/growth/ambassador";
import { ambassadorsEnabled } from "@/lib/growth/flags";

export const dynamic = "force-dynamic";

/**
 * A campus ambassador's link. It stores the code for 30 days and sends the visitor to sign up. It
 * never looks the code up, so it cannot be used to find out which codes exist.
 */
export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code.toUpperCase();
  const response = NextResponse.redirect(new URL(ambassadorsEnabled() && CODE_PATTERN.test(code) ? "/signup" : "/", request.url), 307);
  if (ambassadorsEnabled() && CODE_PATTERN.test(code)) {
    response.cookies.set(REFERRAL_COOKIE, code, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: REFERRAL_COOKIE_DAYS * 86_400,
    });
  }
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("X-Robots-Tag", "noindex");
  return response;
}
