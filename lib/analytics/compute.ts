/**
 * Pure aggregation for the business dashboard. Takes plain rows (already limited to a window by the
 * database read) and returns numbers. No database, no personal text. Every date uses UTC.
 */
import type { Assumptions } from "./assumptions";

const DAY_MS = 24 * 60 * 60 * 1000;

export type PaymentRow = {
  userId: string | null;
  planId: string;
  amountPaise: number;
  status: string;
  createdAt: string;
  refundAmountPaise: number;
  refundedAt: string | null;
};
export type DatedUser = { userId: string | null; createdAt: string };
export type EventRow = DatedUser & { event: string };
export type UsageRow = DatedUser & { feature: string };
export type AiRow = DatedUser & {
  feature: string;
  costUsd: number;
  status: string;
  errorCode: string | null;
  isEstimate: boolean;
};

export const isVaultPayment = (row: Pick<PaymentRow, "planId">): boolean => row.planId.startsWith("vault:");

/** Money came in: paid, or paid and later fully refunded. Created and failed never count. */
export const isCollected = (row: Pick<PaymentRow, "status">): boolean => row.status === "paid" || row.status === "refunded";

/** Refund amount for a row. A fully refunded payment without a recorded amount counts as its full price. */
export function refundedPaise(row: PaymentRow): number {
  if (row.refundAmountPaise > 0) return Math.min(row.refundAmountPaise, row.amountPaise);
  return row.status === "refunded" ? row.amountPaise : 0;
}

const ms = (iso: string): number => new Date(iso).getTime();
export const dayKey = (iso: string): string => iso.slice(0, 10);
export const monthKey = (iso: string): string => iso.slice(0, 7);

export function lastDays(now: Date, days: number): string[] {
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i -= 1) keys.push(new Date(now.getTime() - i * DAY_MS).toISOString().slice(0, 10));
  return keys;
}

export function lastMonths(now: Date, months: number): string[] {
  const keys: string[] = [];
  for (let i = months - 1; i >= 0; i -= 1) {
    keys.push(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)).toISOString().slice(0, 7));
  }
  return keys;
}

export const round2 = (n: number): number => Math.round(n * 100) / 100;
export const paiseToInr = (paise: number): number => round2(paise / 100);
/** Dollar figure derived from rupees at the stated rate. Always an estimate. */
export const inrToUsd = (inr: number, rate: number): number => (rate > 0 ? round2(inr / rate) : 0);

// ---------------------------------------------------------------- cash and refunds
export type CashPoint = { period: string; grossPaise: number; refundPaise: number; netPaise: number; count: number; refundCount: number };

function emptyPoint(period: string): CashPoint {
  return { period, grossPaise: 0, refundPaise: 0, netPaise: 0, count: 0, refundCount: 0 };
}

function bucketCash(rows: readonly PaymentRow[], keys: string[], keyOf: (iso: string) => string): CashPoint[] {
  const points = new Map(keys.map((key) => [key, emptyPoint(key)]));
  for (const row of rows) {
    if (!isCollected(row)) continue;
    const gross = points.get(keyOf(row.createdAt));
    if (gross) {
      gross.grossPaise += row.amountPaise;
      gross.count += 1;
    }
    const refund = refundedPaise(row);
    if (refund > 0) {
      const target = points.get(keyOf(row.refundedAt ?? row.createdAt));
      if (target) {
        target.refundPaise += refund;
        target.refundCount += 1;
      }
    }
  }
  return keys.map((key) => {
    const point = points.get(key) ?? emptyPoint(key);
    return { ...point, netPaise: point.grossPaise - point.refundPaise };
  });
}

export function cashByDay(rows: readonly PaymentRow[], now: Date, days: number): CashPoint[] {
  return bucketCash(rows, lastDays(now, days), dayKey);
}

export function cashByMonth(rows: readonly PaymentRow[], now: Date, months: number): CashPoint[] {
  return bucketCash(rows, lastMonths(now, months), monthKey);
}

export type CashTotals = { grossPaise: number; refundPaise: number; netPaise: number; count: number; passGrossPaise: number; vaultGrossPaise: number };

export function cashTotals(rows: readonly PaymentRow[], since: Date): CashTotals {
  const totals: CashTotals = { grossPaise: 0, refundPaise: 0, netPaise: 0, count: 0, passGrossPaise: 0, vaultGrossPaise: 0 };
  for (const row of rows) {
    if (!isCollected(row) || ms(row.createdAt) < since.getTime()) continue;
    totals.grossPaise += row.amountPaise;
    totals.refundPaise += refundedPaise(row);
    totals.count += 1;
    if (isVaultPayment(row)) totals.vaultGrossPaise += row.amountPaise;
    else totals.passGrossPaise += row.amountPaise;
  }
  return { ...totals, netPaise: totals.grossPaise - totals.refundPaise };
}

/** Share of Pass buyers who bought more than once. Null when nobody bought. Vault payments are not Passes. */
export function repeatPurchase(rows: readonly PaymentRow[]): { buyers: number; repeaters: number; rate: number | null } {
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (!isCollected(row) || isVaultPayment(row) || !row.userId) continue;
    counts.set(row.userId, (counts.get(row.userId) ?? 0) + 1);
  }
  const buyers = counts.size;
  const repeaters = [...counts.values()].filter((n) => n >= 2).length;
  return { buyers, repeaters, rate: buyers === 0 ? null : Math.round((repeaters / buyers) * 1000) / 10 };
}

// ---------------------------------------------------------------- signups and people
export type DayCount = { period: string; count: number };

export function countByDay(createdAts: readonly string[], now: Date, days: number): DayCount[] {
  const keys = lastDays(now, days);
  const counts = new Map(keys.map((key) => [key, 0]));
  for (const iso of createdAts) {
    const key = dayKey(iso);
    if (counts.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return keys.map((period) => ({ period, count: counts.get(period) ?? 0 }));
}

export function distinctUsers(rows: readonly DatedUser[], since: Date): Set<string> {
  const users = new Set<string>();
  for (const row of rows) if (row.userId && ms(row.createdAt) >= since.getTime()) users.add(row.userId);
  return users;
}

export type ActiveUsers = { d1: number; d7: number; d30: number };

/** Distinct signed-in users with any activity in feature_usage, ai_usage or product_events. */
export function activeUsers(sources: readonly (readonly DatedUser[])[], now: Date): ActiveUsers {
  const count = (days: number) => {
    const since = new Date(now.getTime() - days * DAY_MS);
    const users = new Set<string>();
    for (const source of sources) for (const id of distinctUsers(source, since)) users.add(id);
    return users.size;
  };
  return { d1: count(1), d7: count(7), d30: count(30) };
}

export type FunnelStep = { stage: string; event: string; users: number; percentOfFirst: number | null };

export const FUNNEL_STAGES: readonly { stage: string; event: string }[] = [
  { stage: "Signed up", event: "signup" },
  { stage: "Uploaded a resume", event: "resume_uploaded" },
  { stage: "Viewed a match", event: "match_viewed" },
  { stage: "Ran tailoring", event: "tailoring_run" },
  { stage: "Started checkout", event: "pass_checkout_started" },
  { stage: "Bought a Pass", event: "pass_purchased" },
];

export function activationFunnel(events: readonly EventRow[], since: Date): FunnelStep[] {
  const steps = FUNNEL_STAGES.map(({ stage, event }) => ({
    stage,
    event,
    users: distinctUsers(events.filter((row) => row.event === event), since).size,
  }));
  const first = steps[0]?.users ?? 0;
  return steps.map((step) => ({ ...step, percentOfFirst: first > 0 ? Math.round((step.users / first) * 1000) / 10 : null }));
}

export type FeatureAdoption = { feature: string; users: number; uses: number; usesPerUser: number; percentOfActive: number | null };

export function featureAdoption(rows: readonly UsageRow[], since: Date, activeUsers30: number): FeatureAdoption[] {
  const byFeature = new Map<string, { users: Set<string>; uses: number }>();
  for (const row of rows) {
    if (ms(row.createdAt) < since.getTime()) continue;
    const entry = byFeature.get(row.feature) ?? { users: new Set<string>(), uses: 0 };
    entry.uses += 1;
    if (row.userId) entry.users.add(row.userId);
    byFeature.set(row.feature, entry);
  }
  return [...byFeature.entries()]
    .map(([feature, entry]) => ({
      feature,
      users: entry.users.size,
      uses: entry.uses,
      usesPerUser: entry.users.size > 0 ? Math.round((entry.uses / entry.users.size) * 10) / 10 : 0,
      percentOfActive: activeUsers30 > 0 ? Math.round((entry.users.size / activeUsers30) * 1000) / 10 : null,
    }))
    .sort((a, b) => b.uses - a.uses || a.feature.localeCompare(b.feature));
}

// ---------------------------------------------------------------- AI cost
export type AiFeatureCost = { feature: string; calls: number; failed: number; costUsd: number };
export type AiUserCost = { userId: string; costUsd: number; calls: number; failed: number };
export type AiFailure = { errorCode: string; count: number };

export type AiSummary = {
  totalCostUsd: number;
  calls: number;
  failed: number;
  failureRate: number | null;
  estimatedCalls: number;
  byFeature: AiFeatureCost[];
  failures: AiFailure[];
};

export function aiSummary(rows: readonly AiRow[], since: Date): AiSummary {
  const features = new Map<string, AiFeatureCost>();
  const codes = new Map<string, number>();
  let totalCostUsd = 0, calls = 0, failed = 0, estimatedCalls = 0;
  for (const row of rows) {
    if (ms(row.createdAt) < since.getTime()) continue;
    const entry = features.get(row.feature) ?? { feature: row.feature, calls: 0, failed: 0, costUsd: 0 };
    entry.calls += 1;
    entry.costUsd += row.costUsd;
    totalCostUsd += row.costUsd;
    calls += 1;
    if (row.isEstimate) estimatedCalls += 1;
    if (row.status === "error") {
      entry.failed += 1;
      failed += 1;
      const code = row.errorCode ?? "unknown";
      codes.set(code, (codes.get(code) ?? 0) + 1);
    }
    features.set(row.feature, entry);
  }
  return {
    totalCostUsd,
    calls,
    failed,
    failureRate: calls > 0 ? Math.round((failed / calls) * 1000) / 10 : null,
    estimatedCalls,
    byFeature: [...features.values()].sort((a, b) => b.costUsd - a.costUsd),
    failures: [...codes.entries()].map(([errorCode, count]) => ({ errorCode, count })).sort((a, b) => b.count - a.count).slice(0, 10),
  };
}

export function aiCostByUser(rows: readonly AiRow[], since: Date): AiUserCost[] {
  const users = new Map<string, AiUserCost>();
  for (const row of rows) {
    if (!row.userId || ms(row.createdAt) < since.getTime()) continue;
    const entry = users.get(row.userId) ?? { userId: row.userId, costUsd: 0, calls: 0, failed: 0 };
    entry.costUsd += row.costUsd;
    entry.calls += 1;
    if (row.status === "error") entry.failed += 1;
    users.set(row.userId, entry);
  }
  return [...users.values()].sort((a, b) => b.costUsd - a.costUsd);
}

// ---------------------------------------------------------------- margin and overspend
export type PassMargin = {
  planId: string;
  buyers: number;
  payments: number;
  avgPriceUsd: number;
  feeUsd: number;
  avgAiCostUsd: number;
  marginUsd: number;
  marginPercent: number | null;
};

/** Payment fee for one payment of `inr` rupees under the stated assumptions, in rupees. */
export const paymentFeeInr = (inr: number, a: Assumptions): number => (inr * a.paymentFeePercent) / 100 + a.paymentFixedFeeInr;

/**
 * Estimated gross margin per Pass type: average price, minus the assumed payment fee, minus the average
 * AI cost of the people who bought that Pass. Fully refunded payments are left out.
 */
export function marginPerPass(
  payments: readonly PaymentRow[],
  aiByUser: ReadonlyMap<string, number>,
  assumptions: Assumptions,
  since: Date,
): PassMargin[] {
  const plans = new Map<string, { rows: PaymentRow[]; buyers: Set<string> }>();
  for (const row of payments) {
    if (row.status !== "paid" || isVaultPayment(row) || ms(row.createdAt) < since.getTime()) continue;
    const entry = plans.get(row.planId) ?? { rows: [], buyers: new Set<string>() };
    entry.rows.push(row);
    if (row.userId) entry.buyers.add(row.userId);
    plans.set(row.planId, entry);
  }
  return [...plans.entries()]
    .map(([planId, entry]) => {
      const payCount = entry.rows.length;
      const avgInr = entry.rows.reduce((sum, row) => sum + row.amountPaise / 100, 0) / payCount;
      const avgPriceUsd = inrToUsd(avgInr, assumptions.usdInrRate);
      const feeUsd = inrToUsd(paymentFeeInr(avgInr, assumptions), assumptions.usdInrRate);
      const aiTotal = [...entry.buyers].reduce((sum, id) => sum + (aiByUser.get(id) ?? 0), 0);
      const avgAiCostUsd = entry.buyers.size > 0 ? Math.round((aiTotal / entry.buyers.size) * 10000) / 10000 : 0;
      const marginUsd = round2(avgPriceUsd - feeUsd - avgAiCostUsd);
      return {
        planId,
        buyers: entry.buyers.size,
        payments: payCount,
        avgPriceUsd,
        feeUsd,
        avgAiCostUsd,
        marginUsd,
        marginPercent: avgPriceUsd > 0 ? Math.round((marginUsd / avgPriceUsd) * 1000) / 10 : null,
      };
    })
    .sort((a, b) => a.planId.localeCompare(b.planId));
}

export type Overspender = { userId: string; aiCostUsd: number; paidUsd: number; excessUsd: number };

/** Paying users whose estimated AI cost is above what they paid (net of refunds, in dollars at the stated rate). */
export function overspenders(
  aiUsers: readonly AiUserCost[],
  payments: readonly PaymentRow[],
  usdInrRate: number,
  paidSince: Date,
): Overspender[] {
  const paid = new Map<string, number>();
  for (const row of payments) {
    if (!isCollected(row) || !row.userId || ms(row.createdAt) < paidSince.getTime()) continue;
    paid.set(row.userId, (paid.get(row.userId) ?? 0) + (row.amountPaise - refundedPaise(row)));
  }
  const list: Overspender[] = [];
  for (const user of aiUsers) {
    const paise = paid.get(user.userId);
    if (paise === undefined) continue;
    const paidUsd = inrToUsd(paise / 100, usdInrRate);
    if (user.costUsd > paidUsd) {
      list.push({ userId: user.userId, aiCostUsd: user.costUsd, paidUsd, excessUsd: user.costUsd - paidUsd });
    }
  }
  return list.sort((a, b) => b.excessUsd - a.excessUsd);
}

export type CostGroup = "founder" | "paid" | "complimentary" | "expired" | "free" | "unknown";

export function aiCostByGroup(aiUsers: readonly AiUserCost[], groupOf: (userId: string) => CostGroup): { group: CostGroup; users: number; costUsd: number }[] {
  const groups = new Map<CostGroup, { users: number; costUsd: number }>();
  for (const user of aiUsers) {
    const group = groupOf(user.userId);
    const entry = groups.get(group) ?? { users: 0, costUsd: 0 };
    entry.users += 1;
    entry.costUsd += user.costUsd;
    groups.set(group, entry);
  }
  return [...groups.entries()].map(([group, v]) => ({ group, ...v })).sort((a, b) => b.costUsd - a.costUsd);
}

/** First 8 characters of an id. Staff-facing label only. */
export const shortId = (id: string): string => id.slice(0, 8);

/** Local part of an email, trimmed. Never the domain. */
export function emailPrefix(email: string | null | undefined): string | null {
  if (!email) return null;
  const local = email.split("@")[0]?.trim();
  return local ? local.slice(0, 24) : null;
}
