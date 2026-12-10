import { createHash } from "node:crypto";

import type { ResumeDocument } from "../resume-studio/schema";
import { TAILORING_JOB_CHAR_CAP } from "../tailoring/source";

function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/** Spacing, case and line endings do not change the cache key. Clipped to the same cap tailoring uses. */
export function normalisePosting(text: string): string {
  return text
    .replace(/\u0000/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .slice(0, TAILORING_JOB_CHAR_CAP);
}

export function requirementHash(posting: string): string {
  return sha256(normalisePosting(posting));
}

/** Visible sections only: header edits and hidden sections do not change what a report covers. */
export function resumeHash(doc: ResumeDocument): string {
  return sha256(JSON.stringify(doc.sections.filter((section) => !section.hidden)));
}
