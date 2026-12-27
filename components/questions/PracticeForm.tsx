"use client";

import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

const ANSWER_MIN = 20;
const ANSWER_MAX = 4000;

type Feedback = { summary: string; covered: string[]; missing: string[]; suggestions: string[] };
type Reply = { ok?: boolean; error?: string; upgrade?: boolean; feedback?: Feedback };

function Points({ title, points }: { title: string; points: string[] }) {
  if (points.length === 0) return null;
  return (
    <div>
      <h3 className="font-semibold">{title}</h3>
      <ul className="list-disc space-y-1 pl-5">
        {points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
    </div>
  );
}

/** A typed answer and feedback on it. Nothing typed here is saved. */
export function PracticeForm({ questionId }: { questionId: string }) {
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState<Reply | null>(null);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setReply(null);
    try {
      const response = await fetch(`/api/questions/${questionId}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answer }),
      });
      const json = (await response.json().catch(() => null)) as Reply | null;
      setReply(json ?? { error: "Could not write feedback. Try again shortly." });
    } catch {
      setReply({ error: "Network problem. Try again." });
    } finally {
      setBusy(false);
    }
  }

  const feedback = reply?.feedback;
  return (
    <section aria-labelledby="practice-heading" className="space-y-3 rounded-xl border bg-card p-5">
      <h2 id="practice-heading" className="text-lg font-semibold">
        Practise your answer
      </h2>
      <form onSubmit={send} className="space-y-2">
        <label htmlFor="practice-answer" className="block text-sm text-muted-foreground">
          Type your answer as you would say it. It is sent to our AI provider (Groq) to write feedback, and WorkGraph
          does not save it. Leave out names and anything confidential. A free account gets 2 AI practice uses a month.
        </label>
        <Textarea
          id="practice-answer"
          rows={8}
          maxLength={ANSWER_MAX}
          value={answer}
          onChange={(event) => setAnswer(event.target.value)}
        />
        <Button type="submit" className="min-h-11" disabled={busy || answer.trim().length < ANSWER_MIN}>
          {busy ? "Reading your answer..." : "Get feedback"}
        </Button>
      </form>
      {reply?.error ? (
        <p role="alert" className="text-sm text-destructive">
          {reply.error}{" "}
          {reply.upgrade ? (
            <Link href="/pricing" className="underline">
              See the Pass
            </Link>
          ) : null}
        </p>
      ) : null}
      {feedback ? (
        <div role="status" className="space-y-3">
          <p>{feedback.summary}</p>
          <Points title="Covered" points={feedback.covered} />
          <Points title="Missing" points={feedback.missing} />
          <Points title="Try this" points={feedback.suggestions} />
          <p className="text-sm text-muted-foreground">
            Written by AI and can be wrong. It does not predict an interview result.
          </p>
        </div>
      ) : null}
    </section>
  );
}
