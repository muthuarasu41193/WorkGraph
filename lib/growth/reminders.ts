/** Which interview reminders are due today, and what they say. Pure: nothing here reads or sends. */
import { addDaysDateOnly } from "@/lib/applications-followup";
import { WG_COLORS } from "@/lib/design-tokens";

/** A reminder goes out this many days before the date, never on the day itself. */
export const REMINDER_DAYS_BEFORE = [3, 1] as const;
export const MAX_REMINDERS_PER_RUN = 200;

export type InterviewRow = {
  id: string;
  userId: string;
  company: string;
  role: string;
  /** yyyy-mm-dd */
  nextStepDate: string;
};

export type DueReminder = InterviewRow & { daysBefore: number };

/** Rows whose interview date is exactly 3 or 1 days after `today` (yyyy-mm-dd, India time). */
export function dueReminders(rows: readonly InterviewRow[], today: string): DueReminder[] {
  const targets = new Map<string, number>(REMINDER_DAYS_BEFORE.map((days) => [addDaysDateOnly(today, days), days]));
  const due: DueReminder[] = [];
  for (const row of rows) {
    const daysBefore = targets.get(row.nextStepDate.slice(0, 10));
    if (daysBefore !== undefined) due.push({ ...row, daysBefore });
  }
  return due;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const clean = (value: string) => value.replace(/[\r\n]+/g, " ").trim().slice(0, 120);

export type ReminderEmail = { subject: string; html: string; text: string; headers: Record<string, string> };

/**
 * The reminder: one fact, one link to the plan, one way out. The unsubscribe link is in the body and in
 * the List-Unsubscribe headers, so mail apps can offer one tap.
 */
export function buildReminderEmail(input: {
  reminder: DueReminder;
  planUrl: string;
  unsubscribeUrl: string;
  unsubscribePostUrl: string;
}): ReminderEmail {
  const { reminder, planUrl, unsubscribeUrl, unsubscribePostUrl } = input;
  const company = clean(reminder.company);
  const role = clean(reminder.role);
  const when = reminder.daysBefore === 1 ? "tomorrow" : `in ${reminder.daysBefore} days`;
  const subject = `Your ${company} interview is ${when}`;
  const text = [
    `Your interview for ${role} at ${company} is ${when}.`,
    `Open your plan: ${planUrl}`,
    "",
    "You get this because you asked WorkGraph for interview reminders.",
    `Stop them any time: ${unsubscribeUrl}`,
  ].join("\n");
  const html = `
    <div style="font-family:Inter,system-ui,sans-serif;max-width:520px;color:${WG_COLORS.textPrimary}">
      <h1 style="font-size:20px;margin:0 0 12px">Your ${escapeHtml(company)} interview is ${when}</h1>
      <p>Role: ${escapeHtml(role)}</p>
      <p><a href="${escapeHtml(planUrl)}">Open your plan</a></p>
      <p style="font-size:12px;color:${WG_COLORS.textTertiary}">You get this because you asked WorkGraph for interview reminders.
        <a href="${escapeHtml(unsubscribeUrl)}">Stop these reminders</a>.</p>
    </div>`;
  return {
    subject,
    html,
    text,
    headers: {
      "List-Unsubscribe": `<${unsubscribePostUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}

/** A token in an unsubscribe link: 64 hex characters, nothing else. */
export const UNSUBSCRIBE_TOKEN = /^[a-f0-9]{64}$/;
