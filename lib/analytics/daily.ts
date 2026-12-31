/**
 * Numbers for the daily admin dashboard. Pure. Days are India days, because the business sells in India
 * and "today" must roll over at Indian midnight, not at 05:30.
 */
import { GST_RATE_PERCENT } from "@/lib/billing/inr";

import type { Assumptions } from "./assumptions";
import { isCollected, isVaultPayment, paymentFeeInr, refundedPaise, type PaymentRow } from "./compute";

const DAY_MS = 24 * 60 * 60 * 1000;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function istDay(at: Date | string): string {
  const ms = new Date(at).getTime();
  return Number.isNaN(ms) ? "" : new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** The last `days` India days, oldest first, ending today. */
export function istDays(now: Date, days: number): string[] {
  return Array.from({ length: days }, (_, i) => istDay(new Date(now.getTime() - (days - 1 - i) * DAY_MS)));
}

export function sumByDay<T>(rows: readonly T[], dayOf: (row: T) => string, valueOf: (row: T) => number = () => 1): Map<string, number> {
  const out = new Map<string, number>();
  for (const row of rows) {
    const day = dayOf(row);
    out.set(day, (out.get(day) ?? 0) + valueOf(row));
  }
  return out;
}

/** The chosen days against the same number of days before them. */
export type Compared = { current: number; previous: number };
export type Days = { days: readonly string[]; prevDays: readonly string[] };

export function periodRow(byDay: ReadonlyMap<string, number>, { days, prevDays }: Days): Compared {
  const sum = (list: readonly string[]) => list.reduce((n, day) => n + (byDay.get(day) ?? 0), 0);
  return { current: sum(days), previous: sum(prevDays) };
}

type Activity = { userId: string | null; createdAt: string };

/** Distinct people in the given days: one person active on three of them counts once. */
export function distinctPeople(rows: readonly Activity[], days: readonly string[]): number {
  const wanted = new Set(days);
  return new Set(rows.filter((r) => r.userId && wanted.has(istDay(r.createdAt))).map((r) => r.userId)).size;
}

export function distinctByDay(rows: readonly Activity[]): Map<string, number> {
  const people = new Map<string, Set<string>>();
  for (const row of rows) {
    if (!row.userId) continue;
    const day = istDay(row.createdAt);
    people.set(day, (people.get(day) ?? new Set<string>()).add(row.userId));
  }
  return new Map([...people].map(([day, ids]) => [day, ids.size]));
}

export type Money = {
  collectedPaise: number;
  refundPaise: number;
  gstPaise: number;
  feePaise: number;
  aiPaise: number;
  sellerPaise: number;
  keptPaise: number;
  /** Pass sales of the chosen days, after GST and refunds. Over the last 30 days this is the monthly run rate, not MRR. */
  runRatePaise: number;
};

/** Orders opened before this carried the bare price, with no GST on top (the dollar ones included). */
const GST_SINCE = Date.parse("2026-12-18T00:00:00Z");

const gstIn = (paise: number, orderedAt: string): number =>
  Date.parse(orderedAt) < GST_SINCE ? 0 : paise - Math.round((paise * 100) / (100 + GST_RATE_PERCENT));

/** Estimated money left from the given India days (the last 30 when none are given). Leaves out hosting and other fixed bills. */
export function moneyBreakdown(
  payments: readonly PaymentRow[],
  aiCostUsd: number,
  assumptions: Assumptions,
  platformFeeRate: number,
  now: Date,
  chosen: readonly string[] = istDays(now, 30),
): Money {
  const days = new Set(chosen);
  let collected = 0, refunds = 0, gst = 0, fee = 0, seller = 0, passNet = 0;
  for (const row of payments) {
    if (!isCollected(row)) continue;
    const refunded = refundedPaise(row);
    // A refund counts on the day it was made, even when the sale is older than the window.
    if (refunded > 0 && days.has(istDay(row.refundedAt ?? row.createdAt))) {
      refunds += refunded;
      gst -= gstIn(refunded, row.createdAt);
    }
    if (!days.has(istDay(row.createdAt))) continue;
    collected += row.amountPaise;
    gst += gstIn(row.amountPaise, row.createdAt);
    fee += paymentFeeInr(row.amountPaise / 100, assumptions) * 100;
    const kept = row.amountPaise - refunded;
    const keptBeforeGst = kept - gstIn(kept, row.createdAt);
    // As in seller payouts: any refund, even a part, leaves the seller nothing for that sale.
    if (isVaultPayment(row)) seller += refunded > 0 ? 0 : Math.round(keptBeforeGst * (1 - platformFeeRate));
    else if (!row.planId.startsWith("sprint")) passNet += keptBeforeGst;
  }
  const feePaise = Math.round(fee);
  const aiPaise = Math.round(aiCostUsd * assumptions.usdInrRate * 100);
  return {
    collectedPaise: collected,
    refundPaise: refunds,
    gstPaise: gst,
    feePaise,
    aiPaise,
    sellerPaise: seller,
    keptPaise: collected - refunds - gst - feePaise - aiPaise - seller,
    runRatePaise: passNet,
  };
}

/** Active paid-tier accounts: bought ones count as paid, hand-set ones are listed apart, staff not at all. */
export function countPasses(activeIds: readonly string[], buyers: ReadonlySet<string>, staff: ReadonlySet<string>): { paid: number; manual: number } {
  const real = activeIds.filter((id) => !staff.has(id));
  const paid = real.filter((id) => buyers.has(id)).length;
  return { paid, manual: real.length - paid };
}
