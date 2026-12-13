/** Words shown on job rows and the detail panel. Safe to import from the browser. */
import type { RecommendedJobCard } from "../job-dashboard";
import type { JobItem, JobSalary } from "./types";

const DAY_MS = 86_400_000;

function money(value: number, currency: string): string {
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    notation: value >= 10_000 ? "compact" : "standard",
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(value);
}

export function payLabel(salary: JobSalary | null): string | null {
  if (!salary) return null;
  const range =
    salary.min === salary.max ? money(salary.min, salary.currency) : `${money(salary.min, salary.currency)} – ${money(salary.max, salary.currency)}`;
  return `${range} ${salary.period === "hour" ? "an hour" : "a year"}`;
}

const plural = (count: number, unit: string) => `${count} ${unit}${count === 1 ? "" : "s"} ago`;

export function ageLabel(postedAt: string | null, now = Date.now()): string {
  const posted = postedAt ? Date.parse(postedAt) : Number.NaN;
  if (Number.isNaN(posted)) return "Date not given";
  const days = Math.max(0, Math.floor((now - posted) / DAY_MS));
  if (days === 0) return "Today";
  if (days < 7) return plural(days, "day");
  if (days < 31) return plural(Math.floor(days / 7), "week");
  return plural(Math.floor(days / 30), "month");
}

export function initials(company: string): string {
  const words = company.trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((word) => word[0].toUpperCase()).join("") || "?";
}

/** The shape the existing trust, apply and staleness rules read. */
export function toCard(job: JobItem, now = Date.now()): RecommendedJobCard {
  return {
    id: job.id,
    title: job.title,
    company: job.company,
    location: job.location,
    description: job.description ?? "",
    source: job.source as RecommendedJobCard["source"],
    matchLabel: job.matchPercent === null ? "" : `${job.matchPercent}% match`,
    postedAgo: ageLabel(job.postedAt, now).toLowerCase(),
    postedAtIso: job.postedAt,
    kind: "listing" as RecommendedJobCard["kind"],
    classification: null as unknown as RecommendedJobCard["classification"],
    isCommunity: false,
    matchedSkills: job.matchedSkills,
    missingSkills: job.missingSkills,
    applyUrl: job.applyUrl || undefined,
  };
}
