/**
 * Made-up numbers for the earnings dashboard example on the homepage.
 * Nothing here reads real sales. Totals are always derived from these points.
 */

/** What one unlock adds to the example earnings, in paise. A made-up figure, not a price or a share of one. */
export const SAMPLE_PAISE_PER_UNLOCK = 35_000;

export type EarningsPoint = {
  label: string;
  paise: number;
  unlocks: number;
  views: number;
};

export const EARNINGS_RANGES = [
  { id: "30d", label: "30 days", caption: "Every 5 days, last 30 days" },
  { id: "90d", label: "90 days", caption: "Every 15 days, last 90 days" },
  { id: "12m", label: "12 months", caption: "Each month, last 12 months" },
] as const;

export type EarningsRangeId = (typeof EARNINGS_RANGES)[number]["id"];

function series(labels: readonly string[], unlocks: readonly number[], views: readonly number[]): readonly EarningsPoint[] {
  return labels.map((label, index) => ({
    label,
    unlocks: unlocks[index],
    views: views[index],
    paise: unlocks[index] * SAMPLE_PAISE_PER_UNLOCK,
  }));
}

export const SAMPLE_EARNINGS: Record<EarningsRangeId, readonly EarningsPoint[]> = {
  "30d": series(
    ["Day 5", "Day 10", "Day 15", "Day 20", "Day 25", "Day 30"],
    [3, 5, 4, 8, 9, 13],
    [48, 71, 66, 104, 121, 163],
  ),
  "90d": series(
    ["Day 15", "Day 30", "Day 45", "Day 60", "Day 75", "Day 90"],
    [9, 13, 17, 21, 25, 42],
    [131, 188, 240, 297, 352, 573],
  ),
  "12m": series(
    ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    [4, 7, 9, 12, 15, 19, 22, 26, 31, 34, 39, 42],
    [60, 102, 131, 170, 214, 262, 305, 366, 431, 478, 540, 573],
  ),
};

/**
 * Sample entries behind the 30 day total: software loops at large tech companies.
 * The figures are invented and no company is involved.
 */
export const SAMPLE_GUIDES = [
  { title: "Google · Software Engineer L4", place: "Coding, system design, behavioural", unlocks: 19, paise: 19 * SAMPLE_PAISE_PER_UNLOCK },
  { title: "Amazon · SDE II", place: "Online assessment, loop, leadership principles", unlocks: 14, paise: 14 * SAMPLE_PAISE_PER_UNLOCK },
  { title: "Meta (Facebook) · Frontend E5", place: "Coding, product architecture, behavioural", unlocks: 9, paise: 9 * SAMPLE_PAISE_PER_UNLOCK },
] as const;

export const SAMPLE_ACTIVITY = [
  { reader: "India", title: "Google SWE L4" },
  { reader: "Germany", title: "Amazon SDE II" },
  { reader: "Brazil", title: "Google SWE L4" },
  { reader: "Canada", title: "Meta Frontend E5" },
  { reader: "Nigeria", title: "Amazon SDE II" },
] as const;

export function summarizeEarnings(points: readonly EarningsPoint[]): { paise: number; unlocks: number; views: number } {
  return points.reduce(
    (total, point) => ({
      paise: total.paise + point.paise,
      unlocks: total.unlocks + point.unlocks,
      views: total.views + point.views,
    }),
    { paise: 0, unlocks: 0, views: 0 },
  );
}

export function barHeightPercent(value: number, max: number): number {
  return max > 0 ? (value / max) * 100 : 0;
}

/** Running total of earnings, one value per point. */
export function cumulativePaise(points: readonly EarningsPoint[]): number[] {
  return points.map((_, index) => summarizeEarnings(points.slice(0, index + 1)).paise);
}

/** SVG path for values spread across a width, scaled so the largest touches the top. */
export function linePath(values: readonly number[], width: number, height: number): string {
  if (values.length === 0) return "";
  const series = values.length === 1 ? [values[0], values[0]] : values;
  const max = Math.max(...series);
  const round = (value: number) => Math.round(value * 100) / 100;
  return series
    .map((value, index) => {
      const x = round((index / (series.length - 1)) * width);
      const y = round(height - (max > 0 ? (value / max) * height : 0));
      return `${index === 0 ? "M" : "L"}${x},${y}`;
    })
    .join(" ");
}
