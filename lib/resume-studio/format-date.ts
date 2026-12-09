const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const YEAR_MONTH = /^(\d{4})-(\d{2})(?:-\d{2})?$/;

/** `2021-01` and `2021-01-15` become `Jan 2021`. Anything else is kept, trimmed. */
export function formatResumeDate(value: string): string {
  const text = value.trim();
  const match = YEAR_MONTH.exec(text);
  if (!match) return text;
  const month = Number(match[2]);
  if (month < 1 || month > 12) return text;
  return `${MONTHS[month - 1]} ${match[1]}`;
}

/** A current role reads as start to Present. A missing side is left out with its separator. */
export function formatDateRange(start: string, end: string, current: boolean): string {
  const from = formatResumeDate(start);
  const to = current ? "Present" : formatResumeDate(end);
  return [from, to].filter(Boolean).join(" – ");
}
