/**
 * Which tracker rows are at interview stage, for the prompt to prepare. Client-safe and small:
 * the tracker board imports it.
 */
import type { Application } from "@/lib/applications";
import { DEFAULT_FOLLOWUP_NEXT_STEP } from "@/lib/applications-followup";

export type InterviewRow = {
  application: Application;
  /** The next step date, only when the person set one that is still ahead. */
  date: string | null;
};

/** Soonest first; rows without a date keep their order, after the dated ones. */
export function interviewRows(applications: readonly Application[], today: string): InterviewRow[] {
  return applications
    .filter((application) => application.status === "interview")
    .map((application) => {
      const { next_step: step, next_step_date: date } = application;
      // The tracker fills in a follow-up date by itself; that is not an interview date.
      return { application, date: date && date >= today && step !== DEFAULT_FOLLOWUP_NEXT_STEP ? date : null };
    })
    .sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999"));
}

const dayMonth = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** "30 Dec" for a YYYY-MM-DD date. */
export const shortDate = (date: string): string => dayMonth.format(new Date(`${date}T00:00:00Z`));
