/**
 * Server-only guards for admin pages and admin API routes. Non-staff get a 404
 * so the surface stays unlisted. Roles come from the server, never the browser.
 */
import { NextResponse } from "next/server";
import { notFound } from "next/navigation";

import { getSessionUser, type SessionUser } from "@/lib/auth/session-server";

import { resolveStaffRole, roleAtLeast, type StaffDeps } from "./staff";
import type { StaffRole } from "./types";

export type StaffAuthDeps = StaffDeps & {
  getUser?: () => Promise<SessionUser | null>;
};

export type StaffAuthResult =
  | { ok: true; user: SessionUser; role: StaffRole }
  | { ok: false; status: 404 };

/** Signed in, and a staff role of at least `minimum`. Unreadable roles deny everyone. */
export async function authorizeStaff(minimum: StaffRole, deps: StaffAuthDeps = {}): Promise<StaffAuthResult> {
  const user = await (deps.getUser ?? getSessionUser)();
  if (!user) return { ok: false, status: 404 };
  const resolved = await resolveStaffRole(user.id, deps);
  if (resolved.status !== "ok" || !roleAtLeast(resolved.role, minimum) || !resolved.role) {
    return { ok: false, status: 404 };
  }
  return { ok: true, user, role: resolved.role };
}

/** For Server Components: renders the 404 page for anyone who is not staff. */
export async function requireStaffPage(minimum: StaffRole, deps?: StaffAuthDeps): Promise<{ user: SessionUser; role: StaffRole }> {
  const result = await authorizeStaff(minimum, deps);
  if (!result.ok) notFound();
  return { user: result.user, role: result.role };
}

/** For route handlers: `{ ok: false, response }` carries the 404 to return. */
export async function requireStaffApi(
  minimum: StaffRole,
  deps?: StaffAuthDeps,
): Promise<{ ok: true; user: SessionUser; role: StaffRole } | { ok: false; response: NextResponse }> {
  const result = await authorizeStaff(minimum, deps);
  if (result.ok) return result;
  return { ok: false, response: NextResponse.json({ ok: false, error: "Not found" }, { status: 404 }) };
}
