/** Short tags on a job card. Each one restates something the posting or its feed said. Safe to import from the browser. */
import type { JobItem } from "./types";

const NEW_WINDOW_MS = 48 * 3_600_000;

export type JobTag = { id: "new" | "direct" | "visa"; label: string };

export function jobTags(job: Pick<JobItem, "postedAt" | "direct" | "visa">, now = Date.now()): JobTag[] {
  const posted = job.postedAt ? Date.parse(job.postedAt) : Number.NaN;
  const tags: (JobTag | false)[] = [
    now - posted < NEW_WINDOW_MS && { id: "new", label: "New" },
    job.direct && { id: "direct", label: "From the employer" },
    job.visa && { id: "visa", label: "Mentions visa sponsorship" },
  ];
  return tags.filter((tag): tag is JobTag => Boolean(tag));
}
