"use client";

import { Plus } from "lucide-react";
import { flushSync } from "react-dom";

import { QuestionFields } from "@/components/vault/guide-studio/QuestionFields";
import { Button } from "@/components/ui/button";
import { iconClass } from "@/lib/icon-styles";
import { MAX_QUESTIONS_PER_ROUND, type VaultQuestion } from "@/lib/vault/rounds";

type Props = {
  questions: VaultQuestion[];
  proofread: boolean;
  showProblems: boolean;
  onChange: (questions: VaultQuestion[]) => void;
};

/** The id is made once, so bookmarks and notes stay on the question after edits. */
function blankQuestion(): VaultQuestion {
  return { id: `q-${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`, question: "", category: "" };
}

export function QuestionList({ questions, proofread, showProblems, onChange }: Props) {
  const full = questions.length >= MAX_QUESTIONS_PER_ROUND;

  function add() {
    const question = blankQuestion();
    flushSync(() => onChange([...questions, question]));
    document.getElementById(`${question.id}-question`)?.focus();
  }

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-medium">Questions in this round</h3>
        <p className="text-xs text-muted-foreground">
          Each question needs the question, a category and how you answered. Everything else is optional.
        </p>
      </div>
      {questions.map((question, index) => (
        <QuestionFields
          key={question.id}
          number={index + 1}
          question={question}
          proofread={proofread}
          showProblems={showProblems}
          onChange={(patch) =>
            onChange(questions.map((item) => (item.id === question.id ? { ...item, ...patch } : item)))
          }
          onRemove={() => onChange(questions.filter((item) => item.id !== question.id))}
        />
      ))}
      <Button type="button" variant="outline" onClick={add} disabled={full}>
        <Plus className={iconClass()} aria-hidden="true" />
        Add a question
      </Button>
      {full ? (
        <p className="text-xs text-muted-foreground">A round holds up to {MAX_QUESTIONS_PER_ROUND} questions.</p>
      ) : null}
    </div>
  );
}
