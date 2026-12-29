/** Server-only: everything the daily dashboard shows, read once and shaped for the page. */
import type { Result } from "@/lib/admin/store";
import { getVaultPlatformFeeRate } from "@/lib/vault/earnings";

import { activationFunnel, isCollected, type FunnelStep } from "./compute";
import { distinctRow, istDay, istDays, moneyBreakdown, scorecardRow, sumByDay, type Money, type Scorecard } from "./daily";
import { readCheckouts, readQueues, readRecent, readVisits, type Queues, type Recent } from "./daily-read";
import { readAi, readAiBudget, readAssumptionState, readEvents, readPassCounts, readPayments, readSignups, readUsage, type PassCounts } from "./read";

export type Point = { label: string; value: number };
export type Metric = { key: string; label: string; money?: boolean; row: Scorecard | null; unavailable?: string };
export type Source = { name: string; state: "ok" | "empty" | "missing" | "error"; last: string | null; fix?: string };

export type DailyView = {
  today: string;
  metrics: Metric[];
  money: Money | null;
  revenueByDay: Point[] | null;
  signupsByDay: Point[] | null;
  visitsByDay: Point[] | null;
  topPages: { path: string; views: number }[] | null;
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

export async function loadDaily(now: Date = new Date()): Promise<DailyView> {
  const [assumptions, paymentsR, signupsR, passes, eventsR, usageR, aiR, budget, visitsR, checkoutsR, queues, recent] = await Promise.all([
    readAssumptionState(),
    readPayments(now),
    readSignups(now),
    readPassCounts(now),
    readEvents(now),
    readUsage(now),
    readAi(now),
    readAiBudget(),
    readVisits(now),
    readCheckouts(now),
    readQueues(now),
    readRecent(),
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
  const signupByDay = signups && sumByDay(signups, (s) => istDay(s));
  const visitByDay = visits && sumByDay(visits, (v) => v.day, (v) => v.visits);
  const activity = events || usage || ai ? [...(events ?? []), ...(usage ?? []), ...(ai ?? [])] : null;
  const aiByDay = ai && sumByDay(ai, (a) => istDay(a.createdAt), (a) => a.costUsd);

  const metric = (key: string, label: string, result: Result<unknown>, row: Scorecard | null, money = false): Metric => ({ key, label, money, row, unavailable: why(result) });
  const rowOf = (map: Map<string, number> | null) => map && scorecardRow(map, now);
  const metrics: Metric[] = [
    metric("revenue", "Money collected", paymentsR, rowOf(paidByDay), true),
    metric("purchases", "Purchases", paymentsR, collected && scorecardRow(sumByDay(collected, (p) => istDay(p.createdAt)), now)),
    metric("checkouts", "Pass checkouts started", checkoutsR, checkouts && scorecardRow(sumByDay(checkouts, (c) => istDay(c.createdAt)), now)),
    metric("signups", "New signups", signupsR, rowOf(signupByDay)),
    metric("active", "Signed-in people active", usageR, activity && distinctRow(activity, now)),
    metric("visits", "Visits to the site", visitsR, rowOf(visitByDay)),
  ];

  const days = istDays(now, 30);
  const series = (map: Map<string, number> | null, scale = 1): Point[] | null =>
    map && days.map((day) => ({ label: day.slice(5), value: (map.get(day) ?? 0) / scale }));

  const pages = new Map<string, number>();
  for (const v of visits ?? []) if (days.includes(v.day)) pages.set(v.path, (pages.get(v.path) ?? 0) + v.views);

  const aiUsd30 = days.reduce((n, day) => n + (aiByDay?.get(day) ?? 0), 0);
  const since30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  return {
    today: istDay(now),
    metrics,
    money: payments && moneyBreakdown(payments, aiUsd30, assumptions.values, getVaultPlatformFeeRate(), now),
    revenueByDay: series(paidByDay, 100),
    signupsByDay: series(signupByDay),
    visitsByDay: series(visitByDay),
    topPages: visits && [...pages.entries()].map(([path, views]) => ({ path, views })).sort((a, b) => b.views - a.views).slice(0, 8),
    funnel: events && activationFunnel(events, since30),
    passes,
    users: valueOf(signupsR)?.total ?? null,
    queues,
    recent,
    aiBudgetPercent: budget?.percentOfBudget ?? null,
    sources: [
      source("Payments", paymentsR, (collected ?? []).map((p) => p.createdAt), "Run the payments SQL in Supabase."),
      source("Signups", signupsR, signups ?? []),
      source("Visits", visitsR, (visits ?? []).map((v) => v.day), "Run supabase/site-visits-run-now.sql in the Supabase SQL editor."),
      source("Product events (funnel)", eventsR, (events ?? []).map((e) => e.createdAt), "Run the product events SQL in Supabase."),
      source("Feature usage", usageR, (usage ?? []).map((u) => u.createdAt)),
      source("AI cost", aiR, (ai ?? []).map((a) => a.createdAt), "Run supabase/founder-panel-run-now.sql in Supabase."),
    ],
  };
}
