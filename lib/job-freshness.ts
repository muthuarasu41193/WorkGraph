import { isMaybeClosed, postedAgeDays } from "./job-staleness";

/** Plain-language posted time. Unknown dates are omitted rather than invented. */
export function formatJobFreshness(iso: string | null | undefined, now = Date.now(), source?: string | null): string | null {
  const days = postedAgeDays(iso, now);
  if (days == null || days < 0) return null;
  if (days === 0) return "Posted today";
  if (days === 1) return "Posted yesterday";
  if (isMaybeClosed(iso, source, now)) return `Posted ${days} days ago, may no longer be open`;
  return `Posted ${days} days ago`;
}
