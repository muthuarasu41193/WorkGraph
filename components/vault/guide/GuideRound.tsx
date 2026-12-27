import { ChevronDown } from "lucide-react";

import { AiPractice } from "@/components/vault/ai/AiPractice";
import { CodeBlock, GuideHtml, GuideText } from "@/components/vault/guide/GuideText";
import { PrepControls } from "@/components/vault/prep/PrepControls";
import { Badge } from "@/components/ui/badge";
import { FOCUS_RING } from "@/lib/focus-ring";
import { cn } from "@/lib/utils";
import { VAULT_DIFFICULTY_LABELS } from "@/lib/vault";
import type { GuideRoundContent } from "@/lib/vault/guide-content";
import type { PrepState } from "@/lib/vault/prep";
import { QUESTION_CATEGORY_LABELS, QUESTION_FIELDS, type VaultQuestion } from "@/lib/vault/rounds";

export const roundAnchor = (index: number) => `round-${index + 1}`;
export const roundTitle = (name: string, index: number) => name.trim() || `Round ${index + 1}`;

/** The signed-in reader's marks on this guide. Absent hides the preparation controls. */
export type GuidePrep = { experienceId: string; states: Record<string, PrepState> };

/** Set when the reader may use AI practice on this open guide. */
export type GuideAi = { experienceId: string };

/** Shown in the folded row once the controls inside it carry the mark. */
const MARKS = [
  ["Done", "group-has-[[data-prep-status=done]]/question:inline"],
  ["To revise", "group-has-[[data-prep-status=revise]]/question:inline"],
  ["Bookmarked", "group-has-[[data-prep-bookmarked]]/question:inline"],
] as const;

function Block({ title, text }: { title: string; text: string | undefined }) {
  if (!text?.trim()) return null;
  return (
    <div className="space-y-1">
      <h3 className="text-role-caption font-semibold text-ink-muted">{title}</h3>
      <GuideText text={text} />
    </div>
  );
}

function Tags({ title, values }: { title: string; values: string[] | undefined }) {
  if (!values?.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-role-caption font-semibold text-ink-muted">{title}</span>
      {values.map((value) => (
        <Badge key={value} variant="outline">
          {value}
        </Badge>
      ))}
    </div>
  );
}

/** One question, folded until it is opened. */
function Question({ question, prep, ai }: { question: VaultQuestion; prep?: GuidePrep; ai?: GuideAi }) {
  const meta = [
    question.category ? QUESTION_CATEGORY_LABELS[question.category] : "",
    question.difficulty ? VAULT_DIFFICULTY_LABELS[question.difficulty] : "",
    question.skill ?? "",
  ].filter(Boolean);
  const filled = QUESTION_FIELDS.filter(({ key }) => question[key]);
  const heading = (
    <span className="min-w-0 flex-1">
      <span className="block text-role-body text-ink [overflow-wrap:anywhere]">{question.question}</span>
      <span className="block text-role-caption text-ink-muted">
        {meta.join(" · ")}
        {prep
          ? MARKS.map(([label, shown]) => (
              <span key={label} className={cn("hidden font-semibold text-accent", shown)}>
                {" · "}
                {label}
              </span>
            ))
          : null}
      </span>
    </span>
  );

  if (filled.length === 0 && !prep && !ai) {
    return (
      <li id={question.id} className="flex scroll-mt-24 border-b border-hairline py-3 last:border-b-0">
        {heading}
      </li>
    );
  }
  return (
    <li id={question.id} className="group/question scroll-mt-24 border-b border-hairline last:border-b-0">
      <details className="group">
        <summary className={cn("flex min-h-11 cursor-pointer list-none items-start gap-3 py-3", FOCUS_RING)}>
          {heading}
          <ChevronDown className="mt-1 size-4 shrink-0 text-ink-muted group-open:rotate-180" aria-hidden />
        </summary>
        <div className="space-y-4 pb-4">
          {filled.map(({ key, label }) =>
            key === "code" ? (
              <div key={key} className="space-y-1">
                <h4 className="text-role-caption font-semibold text-ink-muted">{label}</h4>
                <CodeBlock code={String(question[key]).replace(/^```.*\n?|\n?```\s*$/g, "")} />
              </div>
            ) : (
              <Block key={key} title={label} text={question[key]} />
            ),
          )}
          {ai ? (
            <AiPractice target={{ kind: "guide", experienceId: ai.experienceId, questionId: question.id }} withFeedback />
          ) : null}
          {prep ? (
            <PrepControls
              target={{ kind: "guide", experienceId: prep.experienceId, questionId: question.id }}
              initial={prep.states[question.id]}
            />
          ) : null}
        </div>
      </details>
    </li>
  );
}

type GuideRoundProps = { round: GuideRoundContent; index: number; prep?: GuidePrep; ai?: GuideAi };

export function GuideRound({ round, index, prep, ai }: GuideRoundProps) {
  const id = roundAnchor(index);
  const meta = [
    round.when,
    round.duration,
    round.format,
    round.difficulty ? VAULT_DIFFICULTY_LABELS[round.difficulty] : "",
  ].filter(Boolean);
  const questions = round.questions ?? [];

  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 space-y-4 border-t border-hairline pt-6">
      <div>
        <p className="text-role-caption text-ink-muted">Round {index + 1}</p>
        <h2 id={`${id}-title`} className="text-role-subheading text-ink [overflow-wrap:anywhere]">
          {roundTitle(round.name, index)}
        </h2>
        {meta.length ? <p className="text-role-caption text-ink-muted">{meta.join(" · ")}</p> : null}
      </div>
      <Tags title="Topics" values={round.topics} />
      <Tags title="Skills evaluated" values={round.skills} />
      {round.descriptionHtml ? <GuideHtml html={round.descriptionHtml} /> : null}
      {round.description?.trim() ? <GuideText text={round.description} /> : null}
      <Block title="What was asked" text={round.asked} />
      <Block title="How I answered" text={round.answered} />
      {questions.length ? (
        <div>
          <h3 className="text-role-caption font-semibold text-ink-muted">
            {questions.length === 1 ? "1 question" : `${questions.length} questions`}
          </h3>
          <ul>
            {questions.map((question) => (
              <Question key={question.id} question={question} prep={prep} ai={ai} />
            ))}
          </ul>
        </div>
      ) : null}
      <Block title="Mistakes" text={round.mistakes} />
      <Block title="How to prepare" text={round.advice} />
      <Block title="Tips" text={round.tips} />
    </section>
  );
}
