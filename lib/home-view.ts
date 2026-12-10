import { formatUsdFromRupees } from "./billing/usd";

/** Below this, a count says "we are small" more than it helps. */
const COUNT_FLOOR = 10;
const DAY = 86_400_000;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function timeAgo(iso: string | null | undefined, now = new Date()): string {
  const then = iso ? new Date(iso).getTime() : Number.NaN;
  if (Number.isNaN(then)) return "";
  const days = Math.floor((now.getTime() - then) / DAY);
  if (days < 1) return "Today";
  if (days < 7) return `${plural(days, "day")} ago`;
  if (days < 30) return `${plural(Math.floor(days / 7), "week")} ago`;
  if (days < 365) return `${plural(Math.floor(days / 30), "month")} ago`;
  return `${plural(Math.floor(days / 365), "year")} ago`;
}

export function browseLabel(count: number): string {
  return count >= COUNT_FLOOR ? `Browse ${count.toLocaleString("en-US")} experiences` : "Browse experiences";
}

export function impactLine(published: number, grossRupees: number): { contributions: string; sales: string | null } {
  return {
    contributions: plural(published, "contribution"),
    sales: grossRupees > 0 ? formatUsdFromRupees(grossRupees) : null,
  };
}

export function recentGuides<T extends { published_at: string | null; skills: string[] }>(guides: T[]): T[] {
  return [...guides]
    .sort((a, b) => (b.published_at ?? "").localeCompare(a.published_at ?? ""))
    .slice(0, 3)
    .map((guide) => ({ ...guide, skills: guide.skills.slice(0, 3) }));
}

/** Three jobs that have a page of their own; employer signals do not. */
export function dashboardJobs<T extends { id: string; title: string; company: string; location: string }>(
  jobs: T[],
  savedIds: string[],
) {
  const saved = new Set(savedIds);
  return jobs
    .filter((job) => !job.id.startsWith("wg-signal-"))
    .slice(0, 3)
    .map(({ id, title, company, location }) => ({ id, title, company, location, saved: saved.has(id) }));
}
