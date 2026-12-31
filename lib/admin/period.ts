/**
 * The date filter used across the admin pages. Pure. Days are India days, matching the dashboard.
 */
import { istDay } from "@/lib/analytics/daily";

const DAY_MS = 24 * 60 * 60 * 1000;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export const MAX_PERIOD_DAYS = 92;
/** Chosen dates reach no further back, so the period before them is still inside the payments read. */
export const EARLIEST_DAYS_AGO = 270;

export const PERIODS = [
  { key: "today", label: "Today", days: 1, endsAgo: 0 },
  { key: "yesterday", label: "Yesterday", days: 1, endsAgo: 1 },
  { key: "7d", label: "7 days", days: 7, endsAgo: 0 },
  { key: "30d", label: "30 days", days: 30, endsAgo: 0 },
  { key: "90d", label: "90 days", days: 90, endsAgo: 0 },
] as const;

export type PeriodKey = (typeof PERIODS)[number]["key"] | "custom";

export type Period = { key: PeriodKey; from: string; to: string; days: string[]; prevDays: string[] };

type Params = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined): string => (Array.isArray(v) ? v[0] : v) ?? "";

/** "YYYY-MM-DD" for a real calendar date, otherwise "". */
export function validDay(value: string | string[] | undefined): string {
  const text = first(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return "";
  const ms = Date.parse(`${text}T00:00:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === text ? text : "";
}

const shift = (day: string, by: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + by * DAY_MS).toISOString().slice(0, 10);

const run = (end: string, length: number): string[] => Array.from({ length }, (_, i) => shift(end, i - length + 1));

function build(key: PeriodKey, to: string, length: number): Period {
  const days = run(to, length);
  return { key, from: days[0], to, days, prevDays: run(shift(days[0], -1), length) };
}

export function parsePeriod(params: Params, now: Date, fallback: (typeof PERIODS)[number]["key"] = "30d"): Period {
  const today = istDay(now);
  const from = validDay(params.from);
  const to = validDay(params.to);
  if (from || to) {
    const [a, b] = [from || to, to || today].sort();
    const floor = shift(today, -EARLIEST_DAYS_AGO);
    const clamp = (day: string) => (day > today ? today : day < floor ? floor : day);
    const end = clamp(b);
    const start = clamp(a);
    const length = Math.round((Date.parse(end) - Date.parse(start)) / DAY_MS) + 1;
    return build("custom", end, Math.min(length, MAX_PERIOD_DAYS));
  }
  const preset = PERIODS.find((p) => p.key === first(params.range)) ?? PERIODS.find((p) => p.key === fallback)!;
  return build(preset.key, shift(today, -preset.endsAgo), preset.days);
}

/** UTC instants for a database filter: from the start of `from` up to, not including, the day after `to`. */
export function dateBounds(range: { from?: string; to?: string }): { gte?: string; lt?: string } {
  const start = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - IST_OFFSET_MS).toISOString();
  const from = validDay(range.from);
  const to = validDay(range.to);
  return { ...(from ? { gte: start(from) } : {}), ...(to ? { lt: start(shift(to, 1)) } : {}) };
}

/**
 * Dates for a list page: a quick period, or From and To as typed with either side open. null means the
 * list is not filtered by date.
 */
export function listDates(params: Params, now: Date): { key: PeriodKey; from: string; to: string } | null {
  const from = validDay(params.from);
  const to = validDay(params.to);
  if (from && to) return from <= to ? { key: "custom", from, to } : { key: "custom", from: to, to: from };
  if (from || to) return { key: "custom", from, to };
  if (!PERIODS.some((p) => p.key === first(params.range))) return null;
  const period = parsePeriod(params, now);
  return { key: period.key, from: period.from, to: period.to };
}
