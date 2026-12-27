"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";

import { FieldLabel, FieldProblem, invalidProps } from "@/components/vault/guide-studio/FieldMeta";
import { ProofreadButton } from "@/components/vault/guide-studio/ProofreadButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FOCUS_RING } from "@/lib/focus-ring";
import { iconClass } from "@/lib/icon-styles";
import { cn } from "@/lib/utils";
import { VAULT_DIFFICULTIES, VAULT_DIFFICULTY_LABELS, type VaultDifficulty } from "@/lib/vault";
import {
  QUESTION_CATEGORIES,
  QUESTION_CATEGORY_LABELS,
  QUESTION_FIELDS,
  questionHasContent,
  ROUND_LABEL_MAX,
  ROUND_TEXT_MAX,
  type QuestionCategory,
  type QuestionTextKey,
  type VaultQuestion,
} from "@/lib/vault/rounds";

const GENERAL: QuestionTextKey[] = ["why", "expects", "structure", "example", "mistakes", "follow_ups", "resources"];
const BY_CATEGORY: Record<QuestionCategory, QuestionTextKey[]> = {
  technical: ["concept", "terms", "code", "complexity", "alternatives", "edge_cases", "real_use"],
  behavioural: ["situation", "task", "action", "result", "why_convincing"],
  managerial: ["decision", "conflict", "team", "impact"],
  other: [],
};
const NOT_SET = "none";

const writtenKeys = (question: VaultQuestion) =>
  QUESTION_FIELDS.map(({ key }) => key).filter((key) => question[key]);

/**
 * The fields for this category, plus any written now or when the question was opened,
 * so a box is not taken away while it is being retyped.
 */
function optionalKeys(question: VaultQuestion, writtenAtStart: QuestionTextKey[]) {
  const wanted = new Set<QuestionTextKey>([
    ...GENERAL,
    ...(question.category ? BY_CATEGORY[question.category] : []),
    ...writtenAtStart,
    ...writtenKeys(question),
  ]);
  return QUESTION_FIELDS.filter(({ key }) => key !== "answered" && wanted.has(key));
}

type Props = {
  number: number;
  question: VaultQuestion;
  proofread: boolean;
  /** Set once the contributor has tried to publish. */
  showProblems: boolean;
  onChange: (patch: Partial<VaultQuestion>) => void;
  onRemove: () => void;
};

export function QuestionFields({ number, question, proofread, showProblems, onChange, onRemove }: Props) {
  const id = (key: string) => `${question.id}-${key}`;
  // A question nobody typed in is not saved, so it shows no problems.
  const check = showProblems && questionHasContent(question);
  const problems = {
    question: check && !question.question.trim() ? "Write the question." : null,
    category: check && !question.category ? "Choose a category." : null,
    answered: check && !question.answered?.trim() ? "Say how you answered." : null,
  };
  const [writtenAtStart] = useState(() => writtenKeys(question));
  const optional = optionalKeys(question, writtenAtStart);
  // Decided once: following the live values would shut the panel on an emptied box.
  const [detailsOpen] = useState(() =>
    Boolean(question.difficulty || question.skill || writtenAtStart.some((key) => key !== "answered")),
  );

  function remove() {
    // Auto-save makes a removal permanent, so typed text is not dropped on one click.
    if (questionHasContent(question) && !window.confirm(`Remove question ${number} and what you wrote in it?`)) return;
    onRemove();
  }

  return (
    <fieldset className="space-y-3 border-t pt-3">
      <legend className="pr-2 text-sm font-medium">Question {number}</legend>
      <div className="space-y-1.5">
        <FieldLabel htmlFor={id("question")} required>
          Question
        </FieldLabel>
        <Textarea
          id={id("question")}
          rows={2}
          maxLength={ROUND_TEXT_MAX}
          value={question.question}
          placeholder="As it was asked, in your own words"
          onChange={(e) => onChange({ question: e.target.value })}
          {...invalidProps(id("question"), problems.question)}
        />
        <FieldProblem id={id("question")} message={problems.question} />
      </div>
      <div className="space-y-1.5 sm:max-w-xs">
        <FieldLabel htmlFor={id("category")} required>
          Category
        </FieldLabel>
        <Select value={question.category} onValueChange={(value) => onChange({ category: value as QuestionCategory })}>
          <SelectTrigger id={id("category")} {...invalidProps(id("category"), problems.category)}>
            <SelectValue placeholder="Choose one" />
          </SelectTrigger>
          <SelectContent>
            {QUESTION_CATEGORIES.map((value) => (
              <SelectItem key={value} value={value}>
                {QUESTION_CATEGORY_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldProblem id={id("category")} message={problems.category} />
      </div>
      <div className="space-y-1.5">
        <FieldLabel htmlFor={id("answered")} required>
          How I answered
        </FieldLabel>
        <Textarea
          id={id("answered")}
          rows={4}
          maxLength={ROUND_TEXT_MAX}
          value={question.answered ?? ""}
          placeholder="What you said or did, even if it did not go well"
          onChange={(e) => onChange({ answered: e.target.value })}
          {...invalidProps(id("answered"), problems.answered)}
        />
        <FieldProblem id={id("answered")} message={problems.answered} />
        {proofread ? (
          <ProofreadButton text={question.answered ?? ""} onAccept={(answered) => onChange({ answered })} />
        ) : null}
      </div>
      <details open={detailsOpen || undefined}>
        <summary className={cn("flex min-h-11 cursor-pointer items-center text-sm text-brand", FOCUS_RING)}>
          Add more detail to question {number} (optional)
        </summary>
        <div className="space-y-3 pt-2">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FieldLabel htmlFor={id("difficulty")}>Difficulty</FieldLabel>
              <Select
                value={question.difficulty ?? ""}
                onValueChange={(value) =>
                  onChange({ difficulty: value === NOT_SET ? undefined : (value as VaultDifficulty) })
                }
              >
                <SelectTrigger id={id("difficulty")}>
                  <SelectValue placeholder="Not set" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NOT_SET}>Not set</SelectItem>
                  {VAULT_DIFFICULTIES.map((value) => (
                    <SelectItem key={value} value={value}>
                      {VAULT_DIFFICULTY_LABELS[value]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <FieldLabel htmlFor={id("skill")}>Skill it tests</FieldLabel>
              <Input
                id={id("skill")}
                maxLength={ROUND_LABEL_MAX}
                value={question.skill ?? ""}
                onChange={(e) => onChange({ skill: e.target.value })}
              />
            </div>
          </div>
          {optional.map(({ key, label }) => (
            <div key={key} className="space-y-1.5">
              <FieldLabel htmlFor={id(key)}>{label}</FieldLabel>
              <Textarea
                id={id(key)}
                rows={key === "code" ? 5 : 2}
                maxLength={ROUND_TEXT_MAX}
                className={key === "code" ? "font-mono" : undefined}
                value={question[key] ?? ""}
                onChange={(e) => onChange({ [key]: e.target.value })}
              />
            </div>
          ))}
        </div>
      </details>
      <Button type="button" variant="ghost" size="sm" onClick={remove} aria-label={`Remove question ${number}`}>
        <Trash2 className={iconClass()} aria-hidden="true" />
        Remove question
      </Button>
    </fieldset>
  );
}
