/**
 * Counts of the live job catalogue by source, country and title family.
 * Shared by /admin/inventory and scripts/count-inventory.ts so both agree.
 */
import { titleFamilyOf } from "../job-match";
import { isJobStale } from "../job-staleness";

export type InventoryRow = {
  source: string;
  external_id: string;
  title: string;
  location: string;
  posted_at: string | null;
};

export type InventoryCountry = "IN" | "US" | "GB" | "CA" | "DE" | "AU" | "SG" | "other" | "remote" | "unknown";

export type InventorySummary = {
  total: number;
  live: number;
  stale: number;
  bySource: Record<string, number>;
  byCountry: Record<string, number>;
  byFamily: Record<string, number>;
  familyByCountry: Record<string, Record<string, number>>;
};

const NAMED: ReadonlySet<string> = new Set(["IN", "US", "GB", "CA", "DE", "AU", "SG"]);

// Order matters: a posting counts once, and India is checked first.
const LOCATION_PATTERNS: Array<[InventoryCountry, RegExp]> = [
  ["IN", /\b(india|bengaluru|bangalore|hyderabad|pune|mumbai|delhi|gurgaon|gurugram|noida|chennai|kolkata|ahmedabad)\b/i],
  [
    "US",
    /\b(united states|usa|new york|san francisco|seattle|austin|boston|chicago|los angeles|denver|atlanta|washington|california|texas|indiana|illinois|florida|virginia|colorado|ohio|pennsylvania|north carolina|massachusetts)\b/i,
  ],
  // Two-letter state codes are case-sensitive. DE is left out: it is also Germany.
  [
    "US",
    /\bUS\b|\bU\.S\.|,\s*(AL|AK|AZ|AR|CA|CO|CT|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)\b/,
  ],
  ["GB", /\b(united kingdom|england|scotland|london|manchester|edinburgh)\b|\bUK\b/i],
  ["CA", /\b(canada|toronto|vancouver|montreal|ottawa)\b/i],
  ["DE", /\b(germany|deutschland|berlin|munich|hamburg)\b/i],
  ["AU", /\b(australia|sydney|melbourne|brisbane)\b/i],
  ["SG", /\bsingapore\b/i],
  ["remote", /\bremote\b/i],
];

export function countryOf(row: InventoryRow): InventoryCountry {
  const adzuna = /^adzuna:([a-z]{2}):/.exec(row.external_id);
  if (adzuna) {
    const code = adzuna[1].toUpperCase();
    return NAMED.has(code) ? (code as InventoryCountry) : "other";
  }
  for (const [country, pattern] of LOCATION_PATTERNS) {
    if (pattern.test(row.location)) return country;
  }
  return "unknown";
}

// Counting only. Ranking gets a finance family with the phase 1 title families.
const FINANCE = /\b(finance|financial|accountant|accounting|controller|treasury|audit|auditor)\b|\bfp&a\b/i;

export function familyOf(title: string): string {
  return titleFamilyOf(title) ?? (FINANCE.test(title) ? "finance" : "other");
}

function bump(counts: Record<string, number>, key: string): void {
  counts[key] = (counts[key] ?? 0) + 1;
}

export function summarizeInventory(rows: InventoryRow[], now = Date.now()): InventorySummary {
  const summary: InventorySummary = {
    total: rows.length,
    live: 0,
    stale: 0,
    bySource: {},
    byCountry: {},
    byFamily: {},
    familyByCountry: {},
  };
  for (const row of rows) {
    if (isJobStale(row.posted_at, now)) {
      summary.stale += 1;
      continue;
    }
    summary.live += 1;
    const country = countryOf(row);
    const family = familyOf(row.title);
    bump(summary.bySource, row.source);
    bump(summary.byCountry, country);
    bump(summary.byFamily, family);
    bump((summary.familyByCountry[family] ??= {}), country);
  }
  return summary;
}

export function sortedCounts(counts: Record<string, number>): Array<[string, number]> {
  return Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function table(heading: string, counts: Record<string, number>): string[] {
  return [
    "",
    `| ${heading} | Live jobs |`,
    "|---|---|",
    ...sortedCounts(counts).map(([key, count]) => `| ${key} | ${count} |`),
  ];
}

export function renderSummary(summary: InventorySummary): string {
  const countries = sortedCounts(summary.byCountry).map(([key]) => key);
  return [
    `Live: ${summary.live} of ${summary.total} (stale: ${summary.stale}).`,
    ...table("Source", summary.bySource),
    ...table("Country", summary.byCountry),
    ...table("Title family", summary.byFamily),
    "",
    `| Family | ${countries.join(" | ")} |`,
    `|---|${countries.map(() => "---|").join("")}`,
    ...sortedCounts(summary.byFamily).map(
      ([family]) =>
        `| ${family} | ${countries.map((c) => summary.familyByCountry[family]?.[c] ?? 0).join(" | ")} |`,
    ),
    "",
  ].join("\n");
}
