/**
 * Who is staff. The source of truth is `staff_roles`. Transitional bridge: while
 * that table is missing or has no founder row, a user whose email is confirmed
 * by Supabase Auth and listed in ADMIN_EMAILS counts as founder. Once a founder
 * row exists the bridge switches itself off. If roles cannot be read, nobody
 * is staff, including the founder.
 */
import { isAdminEmail, isAdminListConfigured } from "@/lib/metrics/admin";
import { uuidSchema } from "@/lib/validation/primitives";

import { supabaseAccessDb, type AccessDb } from "./db";
import type { StaffRole } from "./types";

export type StaffResolution =
  | { status: "ok"; role: StaffRole | null; source: "table" | "bridge" | "none" }
  | { status: "unreadable" };

export type StaffDeps = {
  db?: AccessDb;
  isAdminEmail?: (email: string | null | undefined) => boolean;
  adminListConfigured?: () => boolean;
};

const IDENTITY_TTL_MS = 5 * 60 * 1000;
const IDENTITY_CACHE_MAX = 500;
const identityCache = new Map<string, { at: number; allowed: boolean }>();

const RANK: Record<StaffRole, number> = { support: 1, admin: 2, founder: 3 };

export function roleAtLeast(role: StaffRole | null, minimum: StaffRole): boolean {
  return role !== null && RANK[role] >= RANK[minimum];
}

const NONE: StaffResolution = { status: "ok", role: null, source: "none" };

async function resolveBridge(userId: string, db: AccessDb, deps: StaffDeps): Promise<StaffResolution> {
  const configured = deps.adminListConfigured ?? isAdminListConfigured;
  if (!configured()) return NONE;
  const emailAllowed = deps.isAdminEmail ?? isAdminEmail;
  // Only the production path caches, so tests with fake databases stay exact.
  const useCache = deps.db === undefined;
  const cached = useCache ? identityCache.get(userId) : undefined;
  if (cached && Date.now() - cached.at < IDENTITY_TTL_MS) {
    return cached.allowed ? { status: "ok", role: "founder", source: "bridge" } : NONE;
  }

  const identity = await db.readAuthIdentity(userId);
  if (identity.kind !== "ok") return identity.kind === "missing" ? NONE : { status: "unreadable" };
  const value = identity.value;
  const allowed = Boolean(value && value.emailConfirmed && emailAllowed(value.email));
  if (useCache) {
    if (identityCache.size >= IDENTITY_CACHE_MAX) identityCache.clear();
    identityCache.set(userId, { at: Date.now(), allowed });
  }
  return allowed ? { status: "ok", role: "founder", source: "bridge" } : NONE;
}

export async function resolveStaffRole(userId: string, deps: StaffDeps = {}): Promise<StaffResolution> {
  if (!uuidSchema.safeParse(userId).success) return NONE;
  const db = deps.db ?? supabaseAccessDb;

  const own = await db.readStaffRole(userId);
  if (own.kind === "error") return { status: "unreadable" };
  if (own.kind === "ok" && own.value) return { status: "ok", role: own.value, source: "table" };

  // No role row for this user. The bridge applies only while no founder exists.
  if (own.kind === "ok") {
    const founders = await db.countFounders();
    if (founders.kind === "error") return { status: "unreadable" };
    if (founders.kind === "ok" && founders.value > 0) return NONE;
  }
  return resolveBridge(userId, db, deps);
}

/** The user's staff role, or null when they have none or roles cannot be read. */
export async function getStaffRole(userId: string, deps?: StaffDeps): Promise<StaffRole | null> {
  const resolved = await resolveStaffRole(userId, deps);
  return resolved.status === "ok" ? resolved.role : null;
}
