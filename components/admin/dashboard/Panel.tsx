import type { ReactNode } from "react";

export function Panel({ id, title, note, children }: { id: string; title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mb-10">
      <h2 id={id} className="text-role-title text-fg-primary">{title}</h2>
      {note ? <p className="mt-1 max-w-3xl text-role-body-small text-fg-secondary">{note}</p> : null}
      <div className="mt-3">{children}</div>
    </section>
  );
}

const INDIA = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const DAY = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short" });

/** A time in India, or just the date for day-only values. */
export function when(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return value.length === 10 ? DAY.format(date) : INDIA.format(date);
}
