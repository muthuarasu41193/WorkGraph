/** Server-only: everything the daily dashboard shows for the chosen dates, read once and shaped for the page. */
import type { Period } from "@/lib/admin/period";
import type { Result } from "@/lib/admin/store";
import { getVaultPlatformFeeRate } from "@/lib/vault/earnings";

import { activationFunnel, isCollected, type FunnelStep } from "./compute";
import { distinctByDay, distinctPeople, istDay, istDays, moneyBreakdown, periodRow, sumByDay, type Compared, type Money } from "./daily";
import { DAILY_ROW_CAP, readCheckouts, readQueues, readRecent, readVisitSources, readVisits, type Queues, type Recent } from "./daily-read";
import { readAi, readAiBudget, readAssumptionState, readEvents, readPassCounts, readPayments, readSignups, readUsage, type PassCounts } from "./read";

export type Point = { label: string; value: number };
export type Metric = { key: string; label: string; money?: boolean; row: Compared | null; unavailable?: string };
/** One line of the day-by-day table. null means that source could not be read. */
export type DayRow = {
  day: string;
  visits: number | null;
  signups: number | null;
  active: number | null;
  checkouts: number | null;
  purchases: number | null;
  collectedPaise: number | null;
};
export type Source = { name: string; state: "ok" | "empty" | "missing" | "error"; last: string | null; fix?: string };

export type DailyView = {
  today: string;
  metrics: Metric[];
  period: Period;
  money: Money | null;
  /** Pass sales of the last 30 days, whatever dates are chosen. */
  runRatePaise: number | null;
  daily: DayRow[];
  /** A source hit its row limit, so the oldest days shown may be low. */
  capped: boolean;
  /** The charts cover more days than were chosen, to show a trend. */
  chartsPadded: boolean;
  revenueByDay: Point[] | null;
  signupsByDay: Point[] | null;
  visitsByDay: Point[] | null;
  topPages: { path: string; views: number }[] | null;
  /** Visits of the chosen days by referring site or campaign tag, most first. */
  visitSources: { source: string; visits: number }[] | null;
  funnel: FunnelStep[] | null;
  passes: Result<PassCounts>;
  users: number | null;
  queues: Queues;
  recent: Recent;
  aiBudgetPercent: number | null;
  sources: Source[];
};

const valueOf = <T>(result: Result<T>): T | null => (result.kind === "ok" ? result.value : null);
const why = (result: Result<unknown>): string | undefined =>
  result.kind === "missing" ? "Not set up yet" : result.kind === "error" ? "Could not load" : undefined;

function source(name: string, result: Result<unknown>, times: readonly string[], fix?: string): Source {
  if (result.kind !== "ok") return { name, state: result.kind, last: null, fix };
  const last = times.reduce((best, t) => (t > best ? t : best), "");
  return { name, state: last ? "ok" : "empty", last: last || null };
}

const DAY_MS = 24 * 60 * 60 * 1000;

export async function loadDaily(period: Period, now: Date = new Date()): Promise<DailyView> {
  // The day table and charts show at least a week, ending on the last chosen day.
  const end = Date.parse(`${period.to}T00:00:00Z`);
  const week = Array.from({ length: 7 }, (_, i) => new Date(end - (6 - i) * DAY_MS).toISOString().slice(0, 10));
  const shown = period.days.length >= 7 ? period.days : week;
  const earliest = [period.prevDays[0], shown[0]].sort()[0];
  // Far enough back for every number on the page, and never less than the last 30 days.
  const window = Math.max(31, Math.ceil((now.getTime() - Date.parse(`${earliest}T00:00:00Z`)) / DAY_MS) + 1);

  const [assumptions, paymentsR, signupsR, passes, eventsR, usageR, aiR, budget, visitsR, checkoutsR, queues, recent, sourcesR] = await Promise.all([
    readAssumptionState(),
    readPayments(now),
    readSignups(now, window),
    readPassCounts(now),
    readEvents(now, window),
    readUsage(now, window),
    readAi(now, window),
    readAiBudget(),
    readVisits(now, window),
    readCheckouts(now, window),
    readQueues(now),
    readRecent(),
    readVisitSources(now, window),
  ]);
  const payments = valueOf(paymentsR)?.rows ?? null;
  const signups = valueOf(signupsR)?.createdAts ?? null;
  const events = valueOf(eventsR)?.rows ?? null;
  const usage = valueOf(usageR)?.rows ?? null;
  const ai = valueOf(aiR)?.rows ?? null;
  const visits = valueOf(visitsR);
  const checkouts = valueOf(checkoutsR);

  const collected = payments?.filter(isCollected) ?? null;
  const paidByDay = collected && sumByDay(collected, (p) => istDay(p.createdAt), (p) => p.amountPaise);
  const purchaseByDay = collected && sumByDay(collected, (p) => istDay(p.createdAt));
  const checkoutByDay = checkouts && sumByDay(checkouts, (c) => istDay(c.createdAt));
  const signupByDay = signups && sumByDay(signups, (s) => istDay(s));
  const visitByDay = visits && sumByDay(visits, (v) => v.day, (v) => v.visits);
  const activity = events || usage || ai ? [...(events ?? []), ...(usage ?? []), ...(ai ?? [])] : null;
  const activeByDay = activity && distinctByDay(activity);
  const aiByDay = ai && sumByDay(ai, (a) => istDay(a.createdAt), (a) => a.costUsd);

  const metric = (key: string, label: string, result: Result<unknown>, row: Compared | null, money = false): Metric => ({ key, label, money, row, unavailable: why(result) });
  const rowOf = (map: Map<string, number> | null) => map && periodRow(map, period);
  const metrics: Metric[] = [
    metric("visits", "Visits to the site", visitsR, rowOf(visitByDay)),
    metric("signups", "New signups", signupsR, rowOf(signupByDay)),
    metric("active", "Signed-in people active", usageR, activity && { current: distinctPeople(activity, period.days), previous: distinctPeople(activity, period.prevDays) }),
    metric("checkouts", "Pass checkouts started", checkoutsR, rowOf(checkoutByDay)),
    metric("purchases", "Purchases", paymentsR, rowOf(purchaseByDay)),
    metric("revenue", "Money collected", paymentsR, rowOf(paidByDay), true),
  ];

  const at = (map: Map<string, number> | null, day: string): number | null => map && (map.get(day) ?? 0);
  const daily: DayRow[] = [...shown].reverse().map((day) => ({
    day,
    visits: at(visitByDay, day),
    signups: at(signupByDay, day),
    active: at(activeByDay, day),
    checkouts: at(checkoutByDay, day),
    purchases: at(purchaseByDay, day),
    collectedPaise: at(paidByDay, day),
  }));
  const series = (map: Map<string, number> | null, scale = 1): Point[] | null =>
    map && shown.map((day) => ({ label: day.slice(5), value: (map.get(day) ?? 0) / scale }));

  const chosen = new Set(period.days);
  const pages = new Map<string, number>();
  for (const v of visits ?? []) if (chosen.has(v.day)) pages.set(v.path, (pages.get(v.path) ?? 0) + v.views);

  const bySource = new Map<string, number>();
  const sourceRows = valueOf(sourcesR);
  for (const v of sourceRows ?? []) if (chosen.has(v.day)) bySource.set(v.source, (bySource.get(v.source) ?? 0) + v.visits);

  const aiUsd = (days: readonly string[]) => days.reduce((n, day) => n + (aiByDay?.get(day) ?? 0), 0);
  const rate = getVaultPlatformFeeRate();
  const money = (days: readonly string[]) => payments && moneyBreakdown(payments, aiUsd(days), assumptions.values, rate, now, days);

  return {
    today: istDay(now),
    period,
    metrics,
    money: money(period.days),
    runRatePaise: money(istDays(now, 30))?.runRatePaise ?? null,
    daily,
    capped:
      [paymentsR, signupsR, eventsR, usageR, aiR].some((r) => r.kind === "ok" && r.value.capped) ||
      [visits, checkouts, valueOf(sourcesR)].some((rows) => (rows?.length ?? 0) >= DAILY_ROW_CAP),
    chartsPadded: shown.length > period.days.length,
    revenueByDay: series(paidByDay, 100),
    signupsByDay: series(signupByDay),
    visitsByDay: series(visitByDay),
    topPages: visits && [...pages.entries()].map(([path, views]) => ({ path, views })).sort((a, b) => b.views - a.views).slice(0, 8),
    visitSources: sourceRows && [...bySource.entries()].map(([name, count]) => ({ source: name, visits: count })).sort((a, b) => b.visits - a.visits).slice(0, 12),
    funnel: events && activationFunnel(events.filter((e) => chosen.has(istDay(e.createdAt))), new Date(0)),
    passes,
    users: valueOf(signupsR)?.total ?? null,
    queues,
    recent,
    aiBudgetPercent: budget?.percentOfBudget ?? null,
    sources: [
      source("Payments", paymentsR, (collected ?? []).map((p) => p.createdAt), "Run the payments SQL in Supabase."),
      source("Signups", signupsR, signups ?? []),
      source("Visits", visitsR, (visits ?? []).map((v) => v.day), "Run supabase/site-visits-run-now.sql in the Supabase SQL editor."),
      source("Visit sources", sourcesR, (sourceRows ?? []).map((v) => v.day), "Run supabase/site-visit-sources-run-now.sql in the Supabase SQL editor."),
      source("Product events (funnel)", eventsR, (events ?? []).map((e) => e.createdAt), "Run the product events SQL in Supabase."),
      source("Feature usage", usageR, (usage ?? []).map((u) => u.createdAt)),
      source("AI cost", aiR, (ai ?? []).map((a) => a.createdAt), "Run supabase/founder-panel-run-now.sql in Supabase."),
    ],
  };
}
