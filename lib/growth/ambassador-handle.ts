/** Ambassador routes. Order: same origin, open flag, sign-in, rate limit, validation, store. */
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { requireStaffApi } from "@/lib/access/require-staff";
import { isSameOrigin } from "@/lib/admin/route-helpers";
import { getSessionUser, type SessionUser } from "@/lib/auth/session-server";
import { checkRateLimit } from "@/lib/hidden-opportunities/rate-limit";
import { logRouteError } from "@/lib/security/log";

import { applicationSchema, CODE_PATTERN, decisionSchema, REFERRAL_COOKIE } from "./ambassador";
import { supabaseAmbassadorStore, type AmbassadorStore } from "./ambassador-store";
import { ambassadorsEnabled } from "./flags";

export type AmbassadorDeps = {
  store?: AmbassadorStore;
  getUser?: () => Promise<Pick<SessionUser, "id"> | null>;
  rateLimit?: typeof checkRateLimit;
  enabled?: boolean;
  /** The referral cookie's value, when the browser sent one. */
  readCookie?: () => Promise<string | undefined>;
  now?: Date;
};

function answer(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}
const fail = (status: number, error: string) => answer({ ok: false, error }, status);

type Gate = { response: NextResponse } | { user: Pick<SessionUser, "id"> };

async function gate(request: Request, deps: AmbassadorDeps, key: string, limit: number): Promise<Gate> {
  if (!isSameOrigin(request)) return { response: fail(403, "Not allowed.") };
  if (!(deps.enabled ?? ambassadorsEnabled())) return { response: fail(404, "Not available.") };
  const user = await (deps.getUser ?? getSessionUser)();
  if (!user) return { response: fail(401, "Sign in first.") };
  const rate = (deps.rateLimit ?? checkRateLimit)(`${key}:${user.id}`, { limit, windowMs: 60_000 });
  if (!rate.allowed) return { response: fail(429, "Too many requests. Wait a minute and try again.") };
  return { user };
}

export async function handleAmbassadorApply(request: Request, deps: AmbassadorDeps = {}): Promise<NextResponse> {
  try {
    const checked = await gate(request, deps, "ambassador-apply", 5);
    if ("response" in checked) return checked.response;
    const parsed = applicationSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail(400, "Enter your college name and tick the box to agree.");
    const state = await (deps.store ?? supabaseAmbassadorStore).apply(checked.user.id, parsed.data.college);
    return answer({ ok: true, state }, 200);
  } catch (error) {
    logRouteError("ambassador/apply", error);
    return fail(500, "Could not send that. Try again shortly.");
  }
}

/** Called once a session by a signed-in browser. The cookie is cleared whatever the outcome. */
export async function handleReferralClaim(request: Request, deps: AmbassadorDeps = {}): Promise<NextResponse> {
  try {
    const checked = await gate(request, deps, "ambassador-claim", 10);
    if ("response" in checked) return checked.response;
    const code = (await (deps.readCookie ?? (async () => (await cookies()).get(REFERRAL_COOKIE)?.value))())?.toUpperCase();
    if (!code || !CODE_PATTERN.test(code)) return answer({ ok: true, state: "none" }, 200);
    const state = await (deps.store ?? supabaseAmbassadorStore).claim(checked.user.id, code, deps.now ?? new Date());
    const response = answer({ ok: true, state }, 200);
    response.cookies.set(REFERRAL_COOKIE, "", { path: "/", maxAge: 0 });
    return response;
  } catch (error) {
    logRouteError("ambassador/claim", error);
    return fail(500, "Could not do that. Try again shortly.");
  }
}

/** Approve or reject an application. Founder and admin only. */
export async function handleAmbassadorDecision(request: Request, deps: AmbassadorDeps = {}): Promise<NextResponse> {
  try {
    if (!isSameOrigin(request)) return fail(403, "Not allowed.");
    const staff = await requireStaffApi("admin");
    if (!staff.ok) return staff.response;
    const parsed = decisionSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail(400, "Send a user id and approved or rejected.");
    const found = await (deps.store ?? supabaseAmbassadorStore).decide(parsed.data.userId, parsed.data.decision, staff.user.id);
    return found ? answer({ ok: true }, 200) : fail(404, "No such application.");
  } catch (error) {
    logRouteError("ambassador/decision", error);
    return fail(500, "Could not do that. Try again shortly.");
  }
}
