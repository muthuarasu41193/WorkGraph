/** Thin helpers over the one decision in canUse(). Server-only. */
import { canUse, type CanUseDeps, type Entitlement } from "@/lib/subscription/entitlements";
import { PAID_FEATURES, type PaidFeature } from "@/lib/subscription/features";

export { getStaffRole, resolveStaffRole, roleAtLeast } from "./staff";
export { requireStaffApi, requireStaffPage } from "./require-staff";
export { decideAccess } from "./decide";
export { loadAccessInputs } from "./load";
export type { StaffRole } from "./types";

export type FeatureLimit = { allowed: boolean; used: number; limit: number; remaining: number | null };

export function checkFeatureLimit(userId: string, feature: PaidFeature, deps?: CanUseDeps): Promise<Entitlement> {
  return canUse(userId, feature, deps);
}

export async function getFeatureUsage(
  userId: string,
  feature: PaidFeature,
  deps?: CanUseDeps,
): Promise<FeatureLimit> {
  const entitlement = await canUse(userId, feature, deps);
  const remaining = entitlement.limit < 0 ? null : Math.max(0, entitlement.limit - entitlement.used);
  return { allowed: entitlement.allowed, used: entitlement.used, limit: entitlement.limit, remaining };
}

export async function getUserEntitlements(
  userId: string,
  deps?: CanUseDeps,
): Promise<Record<PaidFeature, Entitlement>> {
  const entries = await Promise.all(
    PAID_FEATURES.map(async (feature) => [feature, await canUse(userId, feature, deps)] as const),
  );
  return Object.fromEntries(entries) as Record<PaidFeature, Entitlement>;
}

export async function getAvailableFeatures(userId: string, deps?: CanUseDeps): Promise<PaidFeature[]> {
  const all = await getUserEntitlements(userId, deps);
  return PAID_FEATURES.filter((feature) => all[feature].allowed);
}
