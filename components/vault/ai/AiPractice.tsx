"use client";

import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FOCUS_RING } from "@/lib/focus-ring";
import { cn } from "@/lib/utils";
import {
  AI_ANSWER_MAX,
  AI_ANSWER_MIN,
  COACH_ASK_MAX,
  COACH_LABELS,
  type CoachAction,
  type Feedback,
} from "@/lib/vault/ai";
import type { PrepTarget } from "@/lib/vault/prep";

import { AiError, FeedbackNotes, UsefulRating } from "./AiResult";
import { postAi } from "./api";

type Result =
  | { kind: "feedback"; feedback: Feedback; useId: string }
  | { kind: "coach"; text: string; useId: string }
  | { kind: "error"; error: string; upgrade?: boolean };

/**
 * The coach and, for guide questions, answer feedback, folded until wanted. Bank questions have
 * their own answer form, so they show the coach only.
 */
export function AiPractice({ target, withFeedback = false }: { target: PrepTarget; withFeedback?: boolean }) {
  const [answer, setAnswer] = useState("");
  const [ask, setAsk] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const answerId = useId();
  const askId = useId();

  async function run(path: "feedback" | "coach", body: Record<string, unknown>) {
    setBusy(true);
    setResult(null);
    const reply = await postAi<{ useId: string; feedback?: Feedback; text?: string }>(path, { target, ...body });
    setBusy(false);
    if (!reply.ok) return setResult({ kind: "error", error: reply.error, upgrade: reply.upgrade });
    setResult(
      reply.feedback
        ? { kind: "feedback", feedback: reply.feedback, useId: reply.useId }
        : { kind: "coach", text: reply.text ?? "", useId: reply.useId },
    );
  }

  return (
    <details className="rounded-card border border-hairline bg-surface-raised px-4">
      <summary className={cn("flex min-h-11 cursor-pointer items-center text-role-caption font-semibold text-accent", FOCUS_RING)}>
        {withFeedback ? "Practise with AI" : "Ask the AI coach"}
      </summary>
      <div className="space-y-4 pb-4">
        <p className="text-role-caption text-ink-muted">
          This question and what you type are sent to our AI provider (Groq). WorkGraph does not save what you type.
          Leave out names and anything confidential. Each reply uses one of your monthly AI practice uses.
        </p>
        {withFeedback ? (
          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              void run("feedback", { answer });
            }}
          >
            <label htmlFor={answerId} className="block text-role-caption font-semibold text-ink">
              Your answer
            </label>
            <Textarea
              id={answerId}
              rows={6}
              maxLength={AI_ANSWER_MAX}
              value={answer}
              onChange={(event) => setAnswer(event.target.value)}
            />
            <Button type="submit" className="min-h-11" disabled={busy || answer.trim().length < AI_ANSWER_MIN}>
              Check my answer
            </Button>
          </form>
        ) : null}
        <div role="group" aria-label="AI coach" className="flex flex-wrap gap-2">
          {(Object.keys(COACH_LABELS) as Exclude<CoachAction, "ask">[]).map((action) => (
            <Button
              key={action}
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={busy}
              onClick={() => void run("coach", { action })}
            >
              {COACH_LABELS[action]}
            </Button>
          ))}
        </div>
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            void run("coach", { action: "ask", ask });
          }}
        >
          <label htmlFor={askId} className="block text-role-caption font-semibold text-ink">
            Ask about this question
          </label>
          <div className="flex flex-wrap gap-2">
            <Input
              id={askId}
              value={ask}
              maxLength={COACH_ASK_MAX}
              onChange={(event) => setAsk(event.target.value)}
              className="min-w-0 flex-1"
            />
            <Button type="submit" variant="secondary" className="min-h-11" disabled={busy || !ask.trim()}>
              Ask
            </Button>
          </div>
        </form>
        <p role="status" className="text-role-caption text-ink-muted">
          {busy ? "Waiting for the AI..." : ""}
        </p>
        {result?.kind === "error" ? <AiError error={result.error} upgrade={result.upgrade} /> : null}
        {result && result.kind !== "error" ? (
          <div role="status" className="space-y-3 border-t border-hairline pt-3">
            <p className="text-role-caption font-semibold text-accent">General guidance (AI)</p>
            {result.kind === "feedback" ? (
              <FeedbackNotes feedback={result.feedback} />
            ) : (
              <p className="whitespace-pre-line text-role-body text-ink [overflow-wrap:anywhere]">{result.text}</p>
            )}
            <p className="text-role-caption text-ink-muted">
              Written by AI and can be wrong. It does not predict a hiring decision.
            </p>
            <UsefulRating key={result.useId} useId={result.useId} />
          </div>
        ) : null}
      </div>
    </details>
  );
}
