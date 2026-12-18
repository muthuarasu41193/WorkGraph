/** Plans and per-plan feature limits, as the app uses them. Safe to import anywhere (no server code). */

export type PlanTier = "free" | "premium" | "pro";

export type PlanRecord = {
  key: string;
  name: string;
  description: string;
  tier: PlanTier;
  /** Listed price in whole rupees, before GST. Checkout adds GST on top. */
  priceInr: number;
  durationDays: number | null;
  visible: boolean;
  /** For a Pass: can be bought right now. */
  active: boolean;
  sort: number;
  /** Amounts in paise (GST included) this plan charged before a price edit. Open orders at those amounts still verify. */
  previousAmountsPaise: number[];
};

export type LimitPeriod = "month" | "day" | "none";

export type PlanLimitRow = {
  planKey: string;
  featureKey: string;
  /** -1 unlimited, 0 not included. */
  limit: number;
  period: LimitPeriod;
};

export type Catalog = {
  /** "constants" means the plan tables are not set up yet, so the built-in values are used. */
  source: "database" | "constants";
  plans: PlanRecord[];
  limits: PlanLimitRow[];
};

export const PLAN_KEY_PATTERN = /^[a-z][a-z0-9_]{1,31}$/;
export const FEATURE_KEY_PATTERN = /^[a-z][a-z0-9_]{1,63}$/;
