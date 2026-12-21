/** Which tracker rows to ask about, and what to fill in from one. Pure and client-safe. */
import type { Application } from "@/lib/applications";

type Row = Pick<Application, "id" | "company" | "role" | "status" | "next_step_date">;

const SHOWN = 3;

/** The interview date has arrived: the row is at interview and its next step is today or earlier. */
export function isReadyForDebrief(row: Pick<Row, "status" | "next_step_date">, today: Date): boolean {
  return row.status === "interview" && Boolean(row.next_step_date) && row.next_step_date! <= today.toISOString().slice(0, 10);
}

export function interviewsToReport(rows: readonly Row[], today: Date): Row[] {
  return rows.filter((row) => isReadyForDebrief(row, today)).slice(0, SHOWN);
}

export function interviewPrefill(rows: readonly Row[], applicationId: string | null, today: Date) {
  const row = rows.find((item) => item.id === applicationId);
  const past = row?.next_step_date && row.next_step_date <= today.toISOString().slice(0, 10);
  return {
    company: row?.company.slice(0, 80) ?? "",
    role: row?.role.slice(0, 80) ?? "",
    month: (past ? row!.next_step_date! : today.toISOString()).slice(0, 7),
  };
}
