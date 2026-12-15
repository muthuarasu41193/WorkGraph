/**
 * The one permission decision. Pure: no database, no clock, no environment.
 * Order (plan section 6): suspended, founder, feature off, block, grant,
 * paid plan, free limit, deny. Every rule that was looked at lands in `trace`.
 */
import type {
  AccessDecision,
  AccessGrant,
  AccessInputs,
  AccessReason,
  AccessTier,
  TraceStep,
} from "./types";

const PAID_PLAN_KEYS = new Set(["premium", "pro"]);

function isActiveGrant(grant: AccessGrant, now: Date): boolean {
  if (grant.revokedAt) return false;
  return !grant.expiresAt || grant.expiresAt.getTime() > now.getTime();
}

function matchesFeature(grant: AccessGrant, feature: string): boolean {
  return grant.scopeType === "feature" && (grant.scopeKey === feature || grant.scopeKey === "*");
}

function deny(
  inputs: AccessInputs,
  trace: TraceStep[],
  reason: AccessReason,
  extra: Partial<Pick<AccessDecision, "used" | "limit">> = {},
): AccessDecision {
  return {
    allowed: false,
    reason,
    tier: "free",
    limit: extra.limit ?? inputs.freeLimit,
    used: extra.used ?? 0,
    needsUsage: false,
    trace,
  };
}

function allow(trace: TraceStep[], tier: AccessTier): AccessDecision {
  return { allowed: true, reason: "ok", tier, limit: -1, used: 0, needsUsage: false, trace };
}

export function decideAccess(inputs: AccessInputs): AccessDecision {
  const trace: TraceStep[] = [];
  const step = (rule: string, outcome: TraceStep["outcome"], detail: string) => {
    trace.push({ rule, outcome, detail });
  };

  if (!inputs.knownFeature) {
    step("known_feature", "deny", `"${inputs.feature}" is not a registered feature`);
    return deny(inputs, trace, "unavailable", { limit: 0 });
  }
  step("known_feature", "pass", "feature is registered");

  if (!inputs.accessReadable) {
    step("access_data", "deny", "access data could not be read, so nothing is allowed");
    return deny(inputs, trace, "unavailable");
  }
  step("access_data", "pass", "access data read");

  if (inputs.suspended) {
    step("suspended", "deny", "account is suspended");
    return deny(inputs, trace, "suspended");
  }
  step("suspended", "pass", "account is active");

  if (inputs.isFounder) {
    step("founder", "allow", "founder is never limited");
    return allow(trace, "founder");
  }
  step("founder", "skip", "not the founder");

  if (!inputs.featureEnabled) {
    step("feature_enabled", "deny", "feature is switched off");
    return deny(inputs, trace, "disabled");
  }
  step("feature_enabled", "pass", "feature is on");

  const active = inputs.grants.filter((grant) => isActiveGrant(grant, inputs.now));

  if (active.some((grant) => grant.kind === "deny" && matchesFeature(grant, inputs.feature))) {
    step("block", "deny", "an active block applies to this feature");
    return deny(inputs, trace, "blocked");
  }
  step("block", "pass", "no active block");

  if (active.some((grant) => grant.kind === "allow" && matchesFeature(grant, inputs.feature))) {
    step("grant", "allow", "an active feature grant applies");
    return allow(trace, inputs.subscription.isActive ? inputs.subscription.tier : "free");
  }
  const planGrant = active.find(
    (grant) => grant.kind === "allow" && grant.scopeType === "plan" && PAID_PLAN_KEYS.has(grant.scopeKey),
  );
  if (planGrant) {
    step("grant", "allow", `an active ${planGrant.scopeKey} plan grant applies`);
    return allow(trace, planGrant.scopeKey as AccessTier);
  }
  step("grant", "skip", "no active grant");

  const { subscription } = inputs;
  if (subscription.readFailed) {
    step("paid_plan", "deny", "plan could not be read");
    return deny(inputs, trace, "unavailable");
  }
  if (subscription.isActive && subscription.tier !== "free") {
    step("paid_plan", "allow", `active ${subscription.tier} plan`);
    return allow(trace, subscription.tier);
  }
  step("paid_plan", "skip", "no active paid plan");

  if (inputs.freeLimit <= 0) {
    step("free_limit", "deny", "feature is not part of the free plan");
    return deny(inputs, trace, "limit_reached", { limit: 0 });
  }
  if (inputs.used === null) {
    step("free_limit", "pass", "usage not counted yet");
    return { ...deny(inputs, trace, "unavailable"), needsUsage: true };
  }
  if (!Number.isFinite(inputs.used) || inputs.used < 0) {
    step("free_limit", "deny", "usage count is invalid");
    return deny(inputs, trace, "unavailable");
  }
  if (inputs.used < inputs.freeLimit) {
    step("free_limit", "allow", `${inputs.used} of ${inputs.freeLimit} used`);
    return {
      allowed: true,
      reason: "ok",
      tier: "free",
      limit: inputs.freeLimit,
      used: inputs.used,
      needsUsage: false,
      trace,
    };
  }
  step("free_limit", "deny", `${inputs.used} of ${inputs.freeLimit} used`);
  return deny(inputs, trace, "limit_reached", { used: inputs.used });
}
