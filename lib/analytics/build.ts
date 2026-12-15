/**
 * Turns the raw rows from read.ts into the numbers the dashboard shows. Pure and serialisable: the page,
 * the charts and the CSV export all use this one view model. The view never holds a full user id, an email
 * domain or any document text: heavy users carry a short id and an email prefix, and only staff can open the page.
 */
import { derivePlanState } from "@/lib/admin/plan-state";
import type { Result } from "@/lib/admin/store";
import type { AiSpendSummary } from "@/lib/ai";

import type { AssumptionsState } from "./assumptions";
import * as c from "./compute";
import type { Capped, PassCounts, PaymentsRead, PersonInfo, SignupsRead } from "./read";

const DAY_MS = 24 * 60 * 60 * 1000;
export const HEAVY_USER_LIMIT = 10;
export const OVERSPEND_LIST_LIMIT = 20;

export type RawData = {
  assumptions: AssumptionsState;
  payments: Result<PaymentsRead>;
  signups: Result<SignupsRead>;
  passes: Result<PassCounts>;
  events: Result<Capped<c.EventRow>>;
  usage: Result<Capped<c.UsageRow>>;
  ai: Result<Capped<c.AiRow>>;
  people: Result<PersonInfo[]>;
  aiBudget: AiSpendSummary | null;
};

export type HeavyUser = { shortId: string; emailPrefix: string | null; group: c.CostGroup; costUsd: number; calls: number; failed: number };
export type OverspenderView = { shortId: string; emailPrefix: string | null; aiCostUsd: number; paidUsd: number; excessUsd: number };

export type AnalyticsView = {
  generatedAt: string;
  assumptions: AssumptionsState;
  cash: Result<{
    byDay: c.CashPoint[];
    byMonth: c.CashPoint[];
    last30: c.CashTotals;
    last365: c.CashTotals;
    repeat: ReturnType<typeof c.repeatPurchase>;
    capped: boolean;
    refundColumnsMissing: boolean;
  }>;
  signups: Result<{ byDay: c.DayCount[]; last7: number; last30: number; last90: number; total: number | null; capped: boolean }>;
  passes: Result<PassCounts>;
  funnel: Result<{ steps: c.FunnelStep[]; capped: boolean }>;
  active: Result<{ users: c.ActiveUsers; capped: boolean; unavailable: string[] }>;
  adoption: Result<{ rows: c.FeatureAdoption[]; capped: boolean }>;
  ai: Result<{
    summary: c.AiSummary;
    byGroup: { group: c.CostGroup; users: number; costUsd: number }[];
    heavy: HeavyUser[];
    overspend: { list: OverspenderView[]; count: number; totalExcessUsd: number };
    capped: boolean;
    budget: AiSpendSummary | null;
    groupedUsers: number;
    totalUsers: number;
  }>;
  margin: Result<{ rows: c.PassMargin[]; aiIncluded: boolean }>;
};

const ok = <T>(value: T): Result<T> => ({ kind: "ok", value });
const daysBefore = (now: Date, days: number): Date => new Date(now.getTime() - days * DAY_MS);

/** Which users to look up for labels: payers who also cost AI money first, then the heaviest users. */
export function candidateIds(ai: readonly c.AiRow[], payments: readonly c.PaymentRow[], now: Date, limit: number): string[] {
  const users = c.aiCostByUser(ai, daysBefore(now, 90));
  const payers = new Set(payments.filter((p) => c.isCollected(p) && p.userId).map((p) => p.userId as string));
  const ordered = [...users.filter((u) => payers.has(u.userId)), ...users.filter((u) => !payers.has(u.userId))];
  return ordered.slice(0, limit).map((u) => u.userId);
}

function groupFor(people: ReadonlyMap<string, PersonInfo>, now: Date) {
  return (userId: string): c.CostGroup => {
    const person = people.get(userId);
    if (!person) return "unknown";
    if (person.founder) return "founder";
    return derivePlanState({ tier: person.tier, expiresAt: person.expiresAt, hasComplimentary: person.complimentary, now });
  };
}

function buildCash(data: RawData, now: Date): AnalyticsView["cash"] {
  if (data.payments.kind !== "ok") return data.payments;
  const { rows, capped, refundColumnsMissing } = data.payments.value;
  return ok({
    byDay: c.cashByDay(rows, now, 90),
    byMonth: c.cashByMonth(rows, now, 12),
    last30: c.cashTotals(rows, daysBefore(now, 30)),
    last365: c.cashTotals(rows, daysBefore(now, 365)),
    repeat: c.repeatPurchase(rows),
    capped,
    refundColumnsMissing,
  });
}

function buildSignups(data: RawData, now: Date): AnalyticsView["signups"] {
  if (data.signups.kind !== "ok") return data.signups;
  const { createdAts, capped, total } = data.signups.value;
  const byDay = c.countByDay(createdAts, now, 90);
  const sum = (days: number) => byDay.slice(-days).reduce((n, d) => n + d.count, 0);
  return ok({ byDay, last7: sum(7), last30: sum(30), last90: sum(90), total, capped });
}

function buildActive(data: RawData, now: Date): AnalyticsView["active"] {
  const sources = [
    { name: "product events", result: data.events },
    { name: "feature usage", result: data.usage },
    { name: "AI usage", result: data.ai },
  ];
  const usable = sources.filter((s) => s.result.kind === "ok");
  if (usable.length === 0) return data.usage.kind === "error" || data.events.kind === "error" || data.ai.kind === "error" ? { kind: "error" } : { kind: "missing" };
  const rows = usable.map((s) => (s.result as { kind: "ok"; value: Capped<c.DatedUser> }).value.rows);
  const capped = usable.some((s) => (s.result as { kind: "ok"; value: Capped<c.DatedUser> }).value.capped);
  return ok({ users: c.activeUsers(rows, now), capped, unavailable: sources.filter((s) => s.result.kind !== "ok").map((s) => s.name) });
}

function buildAi(data: RawData, now: Date): AnalyticsView["ai"] {
  if (data.ai.kind !== "ok") return data.ai;
  const { rows, capped } = data.ai.value;
  const since = daysBefore(now, 90);
  const summary = c.aiSummary(rows, since);
  const users = c.aiCostByUser(rows, since);
  const people = new Map((data.people.kind === "ok" ? data.people.value : []).map((p) => [p.id, p] as const));
  const groupOf = groupFor(people, now);
  const label = (userId: string) => ({ shortId: c.shortId(userId), emailPrefix: c.emailPrefix(people.get(userId)?.email) });
  const heavy = users.slice(0, HEAVY_USER_LIMIT).map((u): HeavyUser => ({ ...label(u.userId), group: groupOf(u.userId), costUsd: u.costUsd, calls: u.calls, failed: u.failed }));
  const grouped = c.aiCostByGroup(users, groupOf);
  const payments = data.payments.kind === "ok" ? data.payments.value.rows : [];
  const over = data.payments.kind === "ok" ? c.overspenders(users, payments, data.assumptions.values.usdInrRate, daysBefore(now, 90)) : [];
  return ok({
    summary,
    byGroup: grouped,
    heavy,
    overspend: {
      list: over.slice(0, OVERSPEND_LIST_LIMIT).map((o): OverspenderView => ({ ...label(o.userId), aiCostUsd: o.aiCostUsd, paidUsd: o.paidUsd, excessUsd: o.excessUsd })),
      count: over.length,
      totalExcessUsd: over.reduce((n, o) => n + o.excessUsd, 0),
    },
    capped,
    budget: data.aiBudget,
    groupedUsers: users.filter((u) => people.has(u.userId)).length,
    totalUsers: users.length,
  });
}

function buildMargin(data: RawData, now: Date): AnalyticsView["margin"] {
  if (data.payments.kind !== "ok") return data.payments;
  const aiOk = data.ai.kind === "ok";
  const aiByUser = new Map<string, number>();
  if (data.ai.kind === "ok") for (const u of c.aiCostByUser(data.ai.value.rows, daysBefore(now, 90))) aiByUser.set(u.userId, u.costUsd);
  return ok({ rows: c.marginPerPass(data.payments.value.rows, aiByUser, data.assumptions.values, daysBefore(now, 90)), aiIncluded: aiOk });
}

export function buildAnalytics(data: RawData, now: Date): AnalyticsView {
  const active = buildActive(data, now);
  const active30 = active.kind === "ok" ? active.value.users.d30 : 0;
  const since30 = daysBefore(now, 30);
  return {
    generatedAt: now.toISOString(),
    assumptions: data.assumptions,
    cash: buildCash(data, now),
    signups: buildSignups(data, now),
    passes: data.passes,
    funnel: data.events.kind === "ok" ? ok({ steps: c.activationFunnel(data.events.value.rows, since30), capped: data.events.value.capped }) : data.events,
    active,
    adoption: data.usage.kind === "ok" ? ok({ rows: c.featureAdoption(data.usage.value.rows, since30, active30), capped: data.usage.value.capped }) : data.usage,
    ai: buildAi(data, now),
    margin: buildMargin(data, now),
  };
}
