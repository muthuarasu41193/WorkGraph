"use client";

import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import type { Feedback } from "@/lib/vault/ai";

import { postAi } from "./api";

const BASIS: Record<Feedback["basis"], string> = {
  checklist: "Points come from WorkGraph's checklist for this question.",
  guide: "Points come from what the contributor wrote about this question.",
  general: "The guide does not say what they expect, so these points are general guidance.",
};

export function Points({ title, points }: { title: string; points: string[] }) {
  if (points.length === 0) return null;
  return (
    <div>
      <h4 className="text-role-caption font-semibold text-ink-muted">{title}</h4>
      <ul className="list-disc space-y-1 pl-5 text-role-body text-ink [overflow-wrap:anywhere]">
        {points.map((point, index) => (
          <li key={index}>{point}</li>
        ))}
      </ul>
    </div>
  );
}

/** Points covered and missed with notes. No score: text cannot show how someone would do. */
export function FeedbackNotes({ feedback }: { feedback: Feedback }) {
  const total = feedback.covered.length + feedback.missed.length;
  const notes = [
    ["Relevance", feedback.notes.relevance],
    ["Clarity", feedback.notes.clarity],
    ["Structure", feedback.notes.structure],
  ].filter(([, text]) => text);
  return (
    <div className="space-y-3">
      <p className="text-role-body text-ink [overflow-wrap:anywhere]">{feedback.summary}</p>
      {total ? (
        <p className="text-role-body font-semibold text-ink">
          Covered {feedback.covered.length} of {total} points
        </p>
      ) : null}
      <Points title="Covered" points={feedback.covered} />
      <Points title="Missed" points={feedback.missed} />
      {notes.map(([label, text]) => (
        <p key={label} className="text-role-body text-ink [overflow-wrap:anywhere]">
          <span className="font-semibold">{label}:</span> {text}
        </p>
      ))}
      <Points title="Try this" points={feedback.suggestions} />
      <p className="text-role-caption text-ink-muted">{BASIS[feedback.basis]}</p>
    </div>
  );
}

export function AiError({ error, upgrade }: { error: string; upgrade?: boolean }) {
  return (
    <p role="alert" className="text-role-caption text-destructive">
      {error}{" "}
      {upgrade ? (
        <Link href="/pricing" className="underline">
          See the Pass
        </Link>
      ) : null}
    </p>
  );
}

/** Whether a result helped. Nothing else is collected. */
export function UsefulRating({ useId }: { useId: string }) {
  const [state, setState] = useState<"ask" | "sent" | "failed">("ask");
  async function rate(useful: boolean) {
    const result = await postAi("rating", { useId, useful });
    setState(result.ok ? "sent" : "failed");
  }
  if (state === "sent") {
    return (
      <p role="status" className="text-role-caption text-ink-muted">
        Thanks for telling us.
      </p>
    );
  }
  return (
    <div role="group" aria-label="Was this useful?" className="flex flex-wrap items-center gap-2">
      <span className="text-role-caption text-ink-muted">Was this useful?</span>
      <Button type="button" variant="outline" className="min-h-11" onClick={() => void rate(true)}>
        Useful
      </Button>
      <Button type="button" variant="outline" className="min-h-11" onClick={() => void rate(false)}>
        Not useful
      </Button>
      {state === "failed" ? <AiError error="Could not save that." /> : null}
    </div>
  );
}
