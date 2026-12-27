"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { AI_ANSWER_MAX, AI_ANSWER_MIN, type Feedback } from "@/lib/vault/ai";
import type { MockView } from "@/lib/vault/ai-mock";

import { AiError, FeedbackNotes, Points, UsefulRating } from "./AiResult";
import { postAi } from "./api";

function TimeLeft({ startedAt, minutes }: { startedAt?: string; minutes: number }) {
  // Null until mounted, so the server and browser render the same thing.
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const end = (startedAt ? Date.parse(startedAt) : Date.now()) + minutes * 60_000;
    const tick = () => setLeft(Math.max(0, Math.round((end - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [startedAt, minutes]);
  if (left === null) return null;
  return (
    <p className="text-role-caption tabular-nums text-ink-muted">
      {left ? `Time left ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : "Time is up. You can still finish."}
    </p>
  );
}

/** One question at a time, then the result. Written notes live only in this page. */
export function MockRun({ view }: { view: MockView }) {
  const router = useRouter();
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notes, setNotes] = useState<Record<number, Feedback>>({});
  const heading = useRef<HTMLHeadingElement>(null);
  const answerId = useId();
  const position = view.done ? view.total : view.position;
  const shown = useRef(position);

  useEffect(() => {
    if (shown.current === position) return;
    shown.current = position;
    setAnswer("");
    setBusy(false);
    // An error stays: it says why the previous question was closed. The next send clears it.
    heading.current?.focus();
  }, [position]);

  async function send(body: { answer: string } | { skip: true }) {
    if (view.done) return;
    const at = view.position;
    setBusy(true);
    setError("");
    const reply = await postAi<{ feedback: Feedback | null }>(`mock/${view.id}`, { position: at, ...body });
    if (reply.ok) {
      const { feedback } = reply;
      if (feedback) setNotes((current) => ({ ...current, [at]: feedback }));
      router.refresh();
      return;
    }
    setBusy(false);
    setError(reply.error);
    // The reply could not be read, so the question is closed: move on.
    if (reply.status === 502 || reply.status === 409) router.refresh();
  }

  if (!view.done) {
    return (
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-role-caption font-semibold text-accent">
            Question {view.position + 1} of {view.total}
          </p>
          <TimeLeft startedAt={view.startedAt} minutes={view.minutes} />
        </div>
        <h2 ref={heading} tabIndex={-1} className="text-role-subheading text-ink [overflow-wrap:anywhere]">
          {view.question ?? "You can no longer open this question."}
        </h2>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void send({ answer });
          }}
        >
          <label htmlFor={answerId} className="block text-role-caption font-semibold text-ink">
            Your answer
          </label>
          <Textarea
            id={answerId}
            rows={8}
            maxLength={AI_ANSWER_MAX}
            value={answer}
            disabled={view.question === null}
            onChange={(event) => setAnswer(event.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" className="min-h-11" disabled={busy || answer.trim().length < AI_ANSWER_MIN}>
              {busy ? "Sending..." : "Submit answer"}
            </Button>
            <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => void send({ skip: true })}>
              Skip question
            </Button>
          </div>
        </form>
        {error ? <AiError error={error} /> : null}
        <p className="text-role-caption text-ink-muted">You see the result after the last question.</p>
      </section>
    );
  }

  const { summary, outcomes } = view;
  return (
    <section className="space-y-6">
      {error ? <AiError error={error} /> : null}
      <div className="space-y-2">
        <h2 ref={heading} tabIndex={-1} className="text-role-subheading text-ink">
          Your result
        </h2>
        <p className="text-role-body text-ink">
          Covered {summary.covered} of {summary.points} points in {summary.answered}{" "}
          {summary.answered === 1 ? "answer" : "answers"}
          {summary.skipped ? `, ${summary.skipped} not answered` : ""}.
        </p>
        <p className="text-role-body text-ink">{summary.next}</p>
        <p className="text-role-caption text-ink-muted">
          This is AI practice feedback. It can be wrong and does not predict a hiring decision.
        </p>
      </div>
      <ol className="space-y-4">
        {outcomes.map((outcome, index) => (
          <li key={index} className="space-y-3 border-t border-hairline pt-4">
            <h3 className="text-role-body font-semibold text-ink [overflow-wrap:anywhere]">
              {index + 1}. {outcome.question ?? "A question you can no longer open"}
            </h3>
            {notes[index] ? (
              <FeedbackNotes feedback={notes[index]} />
            ) : outcome.state === "done" ? (
              <>
                <Points title="Covered" points={outcome.covered} />
                <Points title="Missed" points={outcome.missed} />
              </>
            ) : (
              <p className="text-role-caption text-ink-muted">
                {outcome.state === "skipped" ? "Skipped" : "Could not be evaluated"}
              </p>
            )}
          </li>
        ))}
      </ol>
      <p className="text-role-caption text-ink-muted">
        Points covered and missed are saved. Written notes are not, so they go when you leave this page.
      </p>
      {view.useId ? <UsefulRating useId={view.useId} /> : null}
      <Button asChild variant="outline" className="min-h-11">
        <Link href="/interview-vault/mock">Start another</Link>
      </Button>
    </section>
  );
}
