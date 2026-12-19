import Link from "next/link";

import { Badge } from "@/components/ui/badge";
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

export function LabelKey({ hasReported }: { hasReported: boolean }) {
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
    </dl>
  );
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
    question.lastReportedOn ? `Last reported ${question.lastReportedOn}` : null,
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
        No questions match these filters. Remove a filter to see more.
      </p>
    );
  }
  return (
    <ul className="divide-y rounded-xl border bg-card">
      {questions.map((question) => (
        <li key={question.id}>
          <Link
            href={`/interview-vault/questions/${question.id}`}
            prefetch={false}
            className="flex flex-col gap-1 p-4 hover:bg-muted focus-visible:outline-2"
          >
            <span className="flex flex-wrap items-center gap-2">
              <LabelBadge label={question.label} />
              <span className="font-medium">{question.title}</span>
            </span>
            <span className="text-sm text-muted-foreground">
              {companyNames ? `${companyNames.get(question.companySlug) ?? question.companySlug} · ` : ""}
              {questionFacts(question)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
