import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { openQuestion } from "@/lib/questions/open-source/data";
import { OPEN_BANK, isFreeToRead, isImportedSource, isOpenBank, sourceLabel } from "@/lib/questions/open-source/sources";
import {
  DIFFICULTY_NAMES,
  DRIVE_NAMES,
  EXPERIENCE_NAMES,
  LABELS,
  LABEL_MEANINGS,
  LABEL_NAMES,
  ROUND_NAMES,
  type QuestionLabel,
  type QuestionSummary,
} from "@/lib/questions/taxonomy";

export function LabelBadge({ label }: { label: QuestionLabel }) {
  return <Badge variant={label === "reported" ? "default" : "outline"}>{LABEL_NAMES[label]}</Badge>;
}

export function OpenSourceBadge() {
  return <Badge variant="secondary">Open source</Badge>;
}

export function LabelKey({ hasReported, hasOpenSource }: { hasReported: boolean; hasOpenSource?: boolean }) {
  return (
    <dl className="space-y-1 text-sm text-muted-foreground">
      {LABELS.filter((label) => label === "practice" || hasReported).map((label) => (
        <div key={label} className="flex items-baseline gap-2">
          <dt>
            <LabelBadge label={label} />
          </dt>
          <dd>{LABEL_MEANINGS[label]}</dd>
        </div>
      ))}
      {hasOpenSource ? (
        <div className="flex items-baseline gap-2">
          <dt>
            <OpenSourceBadge />
          </dt>
          <dd>From a public project, credited on the question. It is not a question any company asked.</dd>
        </div>
      ) : null}
    </dl>
  );
}

/** Month only: a candidate's exact interview day is never shown. */
function monthName(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
}

export function questionFacts(question: QuestionSummary): string {
  return [
    question.role,
    ROUND_NAMES[question.round],
    question.topic,
    DIFFICULTY_NAMES[question.difficulty],
    question.experienceLevel === "any" ? null : EXPERIENCE_NAMES[question.experienceLevel],
    question.driveType === "any" ? null : DRIVE_NAMES[question.driveType],
    question.location,
    question.lastReportedOn ? `Last reported ${monthName(question.lastReportedOn)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function QuestionList({
  questions,
  companyNames,
}: {
  questions: readonly QuestionSummary[];
  /** Leave out on a company page, where the company is already named. */
  companyNames?: ReadonlyMap<string, string>;
}) {
  if (questions.length === 0) {
    return (
      <p className="rounded-xl border p-6 text-sm text-muted-foreground">
        No questions match these filters. Remove a filter, or choose All rounds, to see more.
      </p>
    );
  }
  return (
    <ul className="divide-y rounded-xl border bg-card">
      {questions.map((question) => {
        const open = openQuestion(question.id);
        const ours = open !== null && !isImportedSource(open.source);
        const company = isOpenBank(question) ? OPEN_BANK.name : companyNames?.get(question.companySlug);
        return (
        <li key={question.id}>
          <Link
            href={`/interview-vault/questions/${question.id}`}
            prefetch={false}
            className="flex flex-col gap-1 p-4 hover:bg-muted focus-visible:outline-2"
          >
            <span className="flex flex-wrap items-center gap-2">
              {isOpenBank(question) && !ours ? <OpenSourceBadge /> : <LabelBadge label={question.label} />}
              <span className="font-medium">{question.title}</span>
            </span>
            <span className="text-sm text-muted-foreground">
              {companyNames ? `${company ?? question.companySlug} · ` : ""}
              {questionFacts(question)}
              {open ? ` · Source: ${sourceLabel(open.source)}` : ""}
              {open && isFreeToRead(open) ? " · Free to read" : ""}
            </span>
          </Link>
        </li>
        );
      })}
    </ul>
  );
}
