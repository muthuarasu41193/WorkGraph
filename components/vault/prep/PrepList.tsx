import Link from "next/link";

import { CompanyLogo } from "@/components/jobs/CompanyLogo";
import { RemovePrepButton } from "@/components/vault/prep/PrepControls";
import { FOCUS_RING } from "@/lib/focus-ring";
import { cn } from "@/lib/utils";
import type { PrepRow, PrepTarget } from "@/lib/vault/prep";
import type { PurchasedGuide } from "@/lib/vault/prep-server";

const LIST = "rounded-card border border-hairline bg-surface-raised";
const ROW = "border-b border-hairline last:border-b-0";

function title(row: PrepRow): string {
  if (!row.entry) return "This question was changed or removed";
  if (row.entry.locked) return "Question in a guide you cannot open now";
  return row.entry.title ?? "";
}

const targetOf = (row: PrepRow): PrepTarget =>
  row.kind === "guide"
    ? { kind: "guide", experienceId: row.experienceId, questionId: row.questionId }
    : { kind: "bank", questionId: row.questionId };

function Row({ row }: { row: PrepRow }) {
  const body = (
    <>
      <span className="block text-role-body text-ink [overflow-wrap:anywhere]">{title(row)}</span>
      {row.entry ? (
        <span className="block text-role-caption text-ink-muted [overflow-wrap:anywhere]">{row.entry.context}</span>
      ) : null}
      {row.note ? (
        <span className="mt-1 line-clamp-3 whitespace-pre-wrap text-role-caption text-ink [overflow-wrap:anywhere]">
          Your note: {row.note}
        </span>
      ) : null}
    </>
  );
  return (
    <li className={ROW}>
      {row.entry ? (
        <Link href={row.entry.href} className={cn("block min-h-11 px-5 py-3", FOCUS_RING)}>
          {body}
        </Link>
      ) : (
        <div className="px-5 py-3">{body}</div>
      )}
      {!row.entry || row.entry.locked ? <RemovePrepButton target={targetOf(row)} /> : null}
    </li>
  );
}

export function PrepList({ rows }: { rows: PrepRow[] }) {
  return (
    <ul className={LIST}>
      {rows.map((row) => (
        <Row key={`${row.kind}:${row.experienceId ?? ""}:${row.questionId}`} row={row} />
      ))}
    </ul>
  );
}

export function GuideList({ guides }: { guides: PurchasedGuide[] }) {
  return (
    <ul className={LIST}>
      {guides.map((guide) => (
        <li key={guide.id} className={ROW}>
          <Link href={`/interview-vault/${guide.id}`} className={cn("flex items-center gap-4 px-5 py-3 text-ink", FOCUS_RING)}>
            <CompanyLogo company={guide.company} />
            <span className="min-w-0 flex-1">
              <span className="block text-role-body font-semibold [overflow-wrap:anywhere]">{guide.company}</span>
              <span className="block text-role-caption text-ink-muted [overflow-wrap:anywhere]">{guide.role}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
