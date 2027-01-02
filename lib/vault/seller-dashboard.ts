/**
 * A seller's own sales and views, bucketed for the homepage dashboard. Pure.
 * Days are India days: the launch is India only.
 */
import { summarizeEarnings, type EarningsPoint, type EarningsRangeId } from "../marketing/sample-earnings";

import type { Sale } from "./payouts";

export type DashboardGuide = { id: string; title: string; live: boolean };
export type ViewDay = { experienceId: string; day: string; views: number };
export type DashboardTotals = { paise: number; unlocks: number; views: number };

export type SellerDashboardData = {
  today: DashboardTotals;
  ranges: Record<EarningsRangeId, { points: EarningsPoint[]; summary: DashboardTotals }>;
  /** Best sellers of the last 30 days. */
  topGuides: Array<DashboardGuide & { paise: number; unlocks: number }>;
  latest: Array<{ id: string; title: string; soldAt: string; paise: number }>;
  /** False until daily views are being counted. */
  viewsKnown: boolean;
};

const DAY_MS = 86_400_000;
const INDIA_OFFSET_MS = 5.5 * 3_600_000;
const TOP_GUIDES = 3;
const LATEST_SALES = 3;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** `YYYY-MM-DD` in India. */
export function indiaDay(at: Date): string {
  return new Date(at.getTime() + INDIA_OFFSET_MS).toISOString().slice(0, 10);
}

type Entry = { day: string; paise: number; unlocks: number; views: number };

const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / DAY_MS;
const dayLabel = (day: number) => {
  const date = new Date(day * DAY_MS);
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
};
const monthNumber = (day: string) => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1;

/** `indexOf` returns the bucket of an entry, or a number outside the labels to leave it out. */
function bucket(entries: Entry[], labels: string[], indexOf: (day: string) => number) {
  const points: EarningsPoint[] = labels.map((label, index) => {
    const inside = entries.filter((entry) => indexOf(entry.day) === index);
    return { label, ...total(inside) };
  });
  return { points, summary: summarizeEarnings(points) };
}

function total(entries: Entry[]): DashboardTotals {
  return entries.reduce(
    (sum, entry) => ({
      paise: sum.paise + entry.paise,
      unlocks: sum.unlocks + entry.unlocks,
      views: sum.views + entry.views,
    }),
    { paise: 0, unlocks: 0, views: 0 },
  );
}

/** `count` buckets of `size` days ending today. The oldest one may be shorter than `size`. */
function byDays(entries: Entry[], today: number, days: number, size: number) {
  const count = Math.ceil(days / size);
  const labels = Array.from({ length: count }, (_, index) => dayLabel(today - (count - 1 - index) * size));
  return bucket(entries, labels, (day) => {
    const age = today - dayNumber(day);
    return age >= 0 && age < days ? count - 1 - Math.floor(age / size) : -1;
  });
}

function byMonths(entries: Entry[], today: string) {
  const last = monthNumber(today);
  const labels = Array.from({ length: 12 }, (_, index) => MONTHS[(last - 11 + index) % 12]);
  return bucket(entries, labels, (day) => 11 - (last - monthNumber(day)));
}

export function buildSellerDashboard(input: {
  sales: Sale[];
  guides: DashboardGuide[];
  views: ViewDay[] | null;
  now: Date;
}): SellerDashboardData {
  const today = indiaDay(input.now);
  const todayNumber = dayNumber(today);
  const sales = input.sales
    .filter((sale) => sale.state !== "refunded")
    .map((sale) => ({ sale, day: indiaDay(new Date(sale.soldAt)), paise: Math.round(sale.keepInr * 100) }))
    .sort((a, b) => Date.parse(b.sale.soldAt) - Date.parse(a.sale.soldAt));

  const entries: Entry[] = [
    ...sales.map(({ day, paise }) => ({ day, paise, unlocks: 1, views: 0 })),
    ...(input.views ?? []).map(({ day, views }) => ({ day, paise: 0, unlocks: 0, views })),
  ];

  const recent = sales.filter(({ day }) => todayNumber - dayNumber(day) < 30);
  const topGuides = input.guides
    .map((guide) => {
      const own = recent.filter(({ sale }) => sale.experienceId === guide.id);
      return { ...guide, paise: own.reduce((sum, item) => sum + item.paise, 0), unlocks: own.length };
    })
    .filter((guide) => guide.unlocks > 0)
    .sort((a, b) => b.paise - a.paise || b.unlocks - a.unlocks)
    .slice(0, TOP_GUIDES);

  return {
    today: total(entries.filter((entry) => entry.day === today)),
    ranges: {
      "30d": byDays(entries, todayNumber, 30, 1),
      "90d": byDays(entries, todayNumber, 90, 7),
      "12m": byMonths(entries, today),
    },
    topGuides,
    latest: sales
      .slice(0, LATEST_SALES)
      .map(({ sale, paise }) => ({ id: sale.purchaseId, title: sale.guide, soldAt: sale.soldAt, paise })),
    viewsKnown: input.views !== null,
  };
}
