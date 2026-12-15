import type { SubscriptionTier } from "@/lib/subscription/index";

export type StaffRole = "founder" | "admin" | "support";

export type AccessGrant = {
  kind: "allow" | "deny";
  scopeType: "feature" | "plan";
  scopeKey: string;
  expiresAt: Date | null;
  revokedAt: Date | null;
};

export type AccessReason =
  | "ok"
  | "limit_reached"
  | "unavailable"
  | "suspended"
  | "disabled"
  | "blocked";

export type AccessTier = SubscriptionTier | "founder";

export type TraceOutcome = "allow" | "deny" | "pass" | "skip";

export type TraceStep = { rule: string; outcome: TraceOutcome; detail: string };

export type AccessInputs = {
  now: Date;
  feature: string;
  /** False for a key the code does not know. Fails closed. */
  knownFeature: boolean;
  /** False when suspension, role, feature switch or grants could not be read. Denies everyone. */
  accessReadable: boolean;
  suspended: boolean;
  isFounder: boolean;
  featureEnabled: boolean;
  grants: readonly AccessGrant[];
  subscription: { tier: SubscriptionTier; isActive: boolean; readFailed: boolean };
  /** Free monthly cap. 0 or less means the feature is not free. -1 means unlimited. */
  freeLimit: number;
  /**
   * Monthly cap for people on a paid plan (-1 unlimited), from the plan tables.
   * Missing means unlimited, which is what the built-in plans have.
   */
  paidLimits?: { premium: number; pro: number };
  /** Uses this month, or null when not counted yet. */
  used: number | null;
};

export type AccessDecision = {
  allowed: boolean;
  reason: AccessReason;
  tier: AccessTier;
  /** -1 means unlimited. */
  limit: number;
  used: number;
  /** True when the decision reached the free limit but usage was not counted yet. */
  needsUsage: boolean;
  trace: TraceStep[];
};
