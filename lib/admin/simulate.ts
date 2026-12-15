/** Permission simulator: runs the same loader and the same decideAccess as the product, and returns the trace. */
import { decideAccess } from "@/lib/access/decide";
import { loadAccessInputs, type LoadDeps } from "@/lib/access/load";
import { resolveStaffRole } from "@/lib/access/staff";
import type { AccessDecision, AccessInputs, StaffRole } from "@/lib/access/types";
import { checkSubscription, type SubscriptionStatus } from "@/lib/subscription/index";

export type Simulation = {
  decision: AccessDecision;
  inputs: AccessInputs;
  staffRole: StaffRole | null;
  rolesReadable: boolean;
  subscription: SubscriptionStatus | null;
  /** null means unlimited. */
  remaining: number | null;
};

export async function simulateAccess(userId: string, feature: string, deps: LoadDeps = {}): Promise<Simulation> {
  let subscription: SubscriptionStatus | null = null;
  const readSubscription = deps.readSubscription ?? checkSubscription;
  const inputs = await loadAccessInputs(userId, feature, {
    ...deps,
    readSubscription: async (id) => {
      const status = await readSubscription(id);
      subscription = status;
      return status;
    },
  });
  const decision = decideAccess(inputs);
  const staff = await resolveStaffRole(userId, deps);
  const remaining = decision.limit < 0 ? null : Math.max(0, decision.limit - decision.used);
  return {
    decision,
    inputs,
    staffRole: staff.status === "ok" ? staff.role : null,
    rolesReadable: staff.status === "ok",
    subscription,
    remaining,
  };
}
