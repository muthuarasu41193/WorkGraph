"use client";

import { Check } from "lucide-react";

import { MissingList } from "@/components/vault/guide-studio/MissingList";
import { Progress } from "@/components/ui/progress";
import { FOCUS_RING } from "@/lib/focus-ring";
import { iconClass } from "@/lib/icon-styles";
import { cn } from "@/lib/utils";
import type { PublishProblem } from "@/lib/vault/required-fields";
import type { Progress as Completeness, WizardStep } from "@/lib/vault/wizard";

/** How complete the guide is, with the missing items folded below. */
export function CompletenessSummary(props: {
  progress: Completeness;
  problems: PublishProblem[];
  onJump: (problem: PublishProblem) => void;
  /** The last step shows the list itself. */
  showList: boolean;
}) {
  const { done, total, percent } = props.progress;
  return (
    <div className="space-y-2">
      <p className="text-sm">
        {done} of {total} required items done
      </p>
      <Progress value={percent} aria-label="Guide completeness" />
      {props.showList && props.problems.length > 0 ? (
        <details>
          <summary className={cn("flex min-h-11 cursor-pointer items-center text-sm text-brand", FOCUS_RING)}>
            See what is missing
          </summary>
          <MissingList problems={props.problems} onJump={props.onJump} />
        </details>
      ) : null}
    </div>
  );
}

export function StepList(props: {
  steps: WizardStep[];
  current: number;
  isDone: (step: WizardStep, index: number) => boolean;
  onSelect: (index: number) => void;
}) {
  return (
    <ol className="flex flex-wrap gap-2" aria-label="Form steps">
      {props.steps.map((step, index) => {
        const done = props.isDone(step, index);
        const current = props.current === index;
        return (
          <li key={step.label}>
            <button
              type="button"
              onClick={() => props.onSelect(index)}
              aria-current={current ? "step" : undefined}
              className={cn(
                "flex min-h-11 items-center gap-1.5 rounded-control border px-4 text-xs font-medium transition-colors",
                FOCUS_RING,
                current ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted",
                done && "border-positive/50 text-positive",
              )}
            >
              {done ? <Check className={iconClass()} aria-hidden="true" /> : null}
              {step.label}
              {done ? <span className="sr-only"> (complete)</span> : null}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

const TIPS = [
  "Write each question the way it was asked, in your own words.",
  "Say what you actually answered, including what did not go well.",
  "Note the format and length of each round, and what they pushed on.",
  "Add what you would do differently. It is often the most useful part.",
  "Leave a box empty if you do not remember. Do not guess.",
] as const;

export function GoodGuideTips() {
  return (
    <details>
      <summary className={cn("flex min-h-11 cursor-pointer items-center text-sm text-brand", FOCUS_RING)}>
        What makes a good guide
      </summary>
      <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
        {TIPS.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
    </details>
  );
}
