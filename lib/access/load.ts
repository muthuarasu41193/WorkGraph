/**
 * Gathers everything decideAccess needs. Server-only.
 * A missing new table (not migrated yet) means legacy mode for that input:
 * not suspended, feature on, no grants, and no staff role unless the
 * ADMIN_EMAILS bridge applies. Any other read failure denies.
 */
import { logErrorCode } from "@/lib/security/log";
import { isPaidFeature, type PaidFeature } from "@/lib/subscription/features";
import {
  checkSubscription,
  type SubscriptionStatus,
} from "@/lib/subscription/index";
import { countUsageSince } from "@/lib/subscription/usage";

import { readCatalog } from "@/lib/plans/catalog";
import { limitsForFeature } from "@/lib/plans/limits";
import type { Catalog } from "@/lib/plans/types";

import { decideAccess } from "./decide";
import { supabaseAccessDb, type AccessDb, type Read } from "./db";
import { freeMonthlyLimit, utcMonthWindow } from "./limits";
import { resolveStaffRole, type StaffDeps } from "./staff";
import type { AccessGrant, AccessInputs } from "./types";

export type LoadDeps = StaffDeps & {
  now?: Date;
  readSubscription?: (userId: string) => Promise<SubscriptionStatus>;
  countUsage?: (userId: string, feature: PaidFeature, since: Date) => Promise<number>;
  /** Plan limits. Defaults to the plan tables, or the built-in values while they are missing. */
  readCatalog?: () => Promise<Read<Catalog>>;
};

type AccessState = Pick<
  AccessInputs,
  "accessReadable" | "suspended" | "isFounder" | "featureEnabled" | "grants"
>;

export async function loadAccessState(
  userId: string,
  feature: string,
  deps: StaffDeps = {},
): Promise<AccessState> {
  const db: AccessDb = deps.db ?? supabaseAccessDb;
  const [staff, suspended, enabled, grants] = await Promise.all([
    resolveStaffRole(userId, { ...deps, db }),
    db.readSuspended(userId),
    db.readFeatureEnabled(feature),
    db.readGrants(userId),
  ]);

  const unreadable =
    staff.status === "unreadable" ||
    suspended.kind === "error" ||
    enabled.kind === "error" ||
    grants.kind === "error";
  if (unreadable) {
    logErrorCode("access/load", "access_read_failed");
  }

  const grantRows: readonly AccessGrant[] = grants.kind === "ok" ? grants.value : [];
  return {
    accessReadable: !unreadable,
    suspended: suspended.kind === "ok" && suspended.value,
    isFounder: staff.status === "ok" && staff.role === "founder",
    featureEnabled: enabled.kind === "ok" ? enabled.value !== false : true,
    grants: grantRows,
  };
}

async function readSubscriptionSafely(
  userId: string,
  read: (userId: string) => Promise<SubscriptionStatus>,
): Promise<AccessInputs["subscription"]> {
  try {
    const status = await read(userId);
    return { tier: status.tier, isActive: status.isActive, readFailed: status.readFailed === true };
  } catch {
    return { tier: "free", isActive: false, readFailed: true };
  }
}

function logIfUnreadable(subscription: AccessInputs["subscription"]): void {
  if (subscription.readFailed) logErrorCode("subscription/entitlement", "entitlement_unavailable");
}

async function readCatalogSafely(read: () => Promise<Read<Catalog>>): Promise<Read<Catalog>> {
  try {
    return await read();
  } catch {
    return { kind: "error" };
  }
}

/** Build the inputs, counting usage only when the decision reaches the free limit. */
export async function loadAccessInputs(
  userId: string,
  feature: string,
  deps: LoadDeps = {},
): Promise<AccessInputs> {
  const now = deps.now ?? new Date();
  const known = isPaidFeature(feature);
  const [state, subscription, catalog] = await Promise.all([
    loadAccessState(userId, feature, deps),
    readSubscriptionSafely(userId, deps.readSubscription ?? checkSubscription),
    known ? readCatalogSafely(deps.readCatalog ?? readCatalog) : Promise.resolve(null),
  ]);
  const limits = known && catalog?.kind === "ok" ? limitsForFeature(catalog.value, feature) : null;
  if (known && !limits) logErrorCode("access/load", "plan_catalog_unreadable");

  logIfUnreadable(subscription);
  const base: AccessInputs = {
    now,
    feature,
    knownFeature: known,
    ...state,
    accessReadable: state.accessReadable && (!known || limits !== null),
    subscription,
    freeLimit: limits ? limits.free : known ? freeMonthlyLimit(feature) : 0,
    ...(limits ? { paidLimits: limits.paid } : {}),
    used: null,
  };
  if (!isPaidFeature(feature) || !decideAccess(base).needsUsage) return base;

  const count = deps.countUsage ?? countUsageSince;
  try {
    const used = await count(userId, feature, utcMonthWindow(now).since);
    return { ...base, used };
  } catch {
    logErrorCode("subscription/entitlement", "usage_count_failed");
    return { ...base, used: -1 };
  }
}
