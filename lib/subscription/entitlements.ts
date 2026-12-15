/**
 * Server-only. One gate for paid features. It delegates to lib/access, which
 * decides in a fixed order: suspended, founder, feature off, block, grant,
 * paid plan, free limit, deny.
 * Job search, matching, the tracker, and hidden jobs must not call this.
 */
import { decideAccess } from "@/lib/access/decide";
import { loadAccessInputs, type LoadDeps } from "@/lib/access/load";
import { freeMonthlyLimit, utcMonthWindow } from "@/lib/access/limits";
import type { AccessDecision, AccessReason, AccessTier } from "@/lib/access/types";
import { logErrorCode } from "@/lib/security/log";
import { uuidSchema } from "@/lib/validation/primitives";

import { isPaidFeature, type PaidFeature } from "./features";
import type { SubscriptionStatus } from "./index";

export { freeMonthlyLimit, utcMonthWindow };

export type EntitlementReason = AccessReason;

export type Entitlement = {
  allowed: boolean;
  used: number;
  limit: number;
  resetsAt: string | null;
  tier: AccessTier;
  reason: EntitlementReason;
};

export type CanUseDeps = {
  now?: Date;
  readSubscription?: (userId: string) => Promise<SubscriptionStatus>;
  countUsage?: (userId: string, feature: PaidFeature, since: Date) => Promise<number>;
} & Pick<LoadDeps, "db" | "isAdminEmail" | "adminListConfigured">;

function unavailable(feature: string, now: Date): Entitlement {
  const { resetsAt } = utcMonthWindow(now);
  return {
    allowed: false,
    used: 0,
    limit: isPaidFeature(feature) ? freeMonthlyLimit(feature) : 0,
    resetsAt: resetsAt.toISOString(),
    tier: "free",
    reason: "unavailable",
  };
}

function toEntitlement(decision: AccessDecision, feature: PaidFeature, now: Date): Entitlement {
  const { resetsAt } = utcMonthWindow(now);
  const monthly = resetsAt.toISOString();
  if (decision.allowed && decision.limit === -1) {
    return { allowed: true, used: 0, limit: -1, resetsAt: null, tier: decision.tier, reason: "ok" };
  }
  if (decision.allowed || decision.reason === "limit_reached") {
    return {
      allowed: decision.allowed,
      used: decision.used,
      limit: decision.limit,
      resetsAt: monthly,
      tier: decision.tier,
      reason: decision.reason,
    };
  }
  return {
    allowed: false,
    used: 0,
    limit: freeMonthlyLimit(feature),
    resetsAt: monthly,
    tier: "free",
    reason: decision.reason,
  };
}

/**
 * Founders, active grants and paid Passes are unlimited. Everyone else uses the
 * free monthly cap (UTC). A database error denies the feature. It does not open
 * the free quota. If the new access tables are not migrated yet, behaviour is
 * the same as before they existed (except ADMIN_EMAILS users are the founder).
 */
export async function canUse(
  userId: string,
  feature: PaidFeature,
  deps?: CanUseDeps,
): Promise<Entitlement> {
  const now = deps?.now ?? new Date();

  if (!isPaidFeature(feature) || !uuidSchema.safeParse(userId).success) {
    logErrorCode("subscription/entitlement", "entitlement_unavailable");
    return unavailable(feature, now);
  }

  try {
    const inputs = await loadAccessInputs(userId, feature, { ...deps, now });
    return toEntitlement(decideAccess(inputs), feature, now);
  } catch {
    logErrorCode("subscription/entitlement", "entitlement_unavailable");
    return unavailable(feature, now);
  }
}
