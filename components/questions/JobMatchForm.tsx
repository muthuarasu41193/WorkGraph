"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { JD_MAX, JD_MIN } from "@/lib/questions/match/limits";
import type { PredictedQuestion } from "@/lib/questions/match/predict";
import type { JobQuestions, PredictedState } from "@/lib/questions/match/service";

type Reply = Partial<JobQuestions> & { ok?: boolean; error?: string };
/** The latest result, plus predicted questions from earlier searches: they were counted and are stored nowhere else. */
type Kept = JobQuestions & { earlier: PredictedQuestion[] };
const EARLIER_KEPT = 20;

function keep(next: JobQuestions, previous: Kept | null): Kept {
  const shown = new Set(next.predicted.map((item) => item.question));
  const earlier = [...(previous?.predicted ?? []), ...(previous?.earlier ?? [])].filter((item) => {
    if (shown.has(item.question)) return false;
    shown.add(item.question);
    return true;
  });
  return { ...next, earlier: earlier.slice(0, EARLIER_KEPT) };
}

const NOTES: Partial<Record<PredictedState, string>> = {
  limit: "You have used your free questions for this month, so no predicted questions were written.",
  run_limit: "You have asked for predicted questions many times lately. Try again later.",
  unavailable: "Predicted questions are not available right now.",
  failed: "We could not write predicted questions this time. Try again.",
  not_technical: "This does not read like a technical job, so no questions were written.",
};

const isResult = (value: unknown): value is JobQuestions => {
  const v = value as Partial<JobQuestions> | null;
  return Array.isArray(v?.matched) && Array.isArray(v?.predicted) && Array.isArray(v?.skills);
};

/** The last result stays in this browser only, so a reload does not lose questions that were counted. */
function storageKey(userId: string, scope: string): string {
  return `wg-job-questions:${userId}:${scope}`;
}

const noSubscribe = () => () => {};

function readSaved(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    // Blocked storage only means there is nothing to restore.
    return null;
  }
}

function parseSaved(value: string | null): Kept | null {
  try {
    const saved: unknown = JSON.parse(value ?? "null");
    if (!isResult(saved)) return null;
    const earlier = (saved as Partial<Kept>).earlier;
    return { ...saved, earlier: Array.isArray(earlier) ? earlier : [] };
  } catch {
    return null;
  }
}

function PredictedList({ items }: { items: readonly PredictedQuestion[] }) {
  return (
    <ol className="divide-y divide-hairline border-y border-hairline">
      {items.map((item) => (
        <li key={item.question} className="py-3">
          {item.skill ? <p className="text-role-caption text-ink-subtle">{item.skill}</p> : null}
          <p className="break-words font-medium">{item.question}</p>
          <details>
            <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm underline">
              A strong answer covers
            </summary>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {item.points.map((point, i) => (
                <li key={i} className="break-words">
                  {point}
                </li>
              ))}
            </ul>
          </details>
        </li>
      ))}
    </ol>
  );
}

function Results({ result }: { result: Kept }) {
  const note = NOTES[result.predictedState];
  const none = result.matched.length === 0 && result.predicted.length === 0;
  return (
    <div className="space-y-6">
      {result.skills.length > 0 ? (
        <p className="text-sm text-muted-foreground">Skills read from the job: {result.skills.join(", ")}</p>
      ) : null}
      {note ? (
        <p role="alert" className="rounded-xl border p-4 text-sm">
          {note}{" "}
          {result.predictedState === "limit" ? (
            <Link href="/pricing" className="underline">
              See the Pass
            </Link>
          ) : null}
        </p>
      ) : null}

      {result.predicted.length > 0 ? (
        <section aria-labelledby="predicted-heading" className="space-y-3">
          <h2 id="predicted-heading" className="text-lg font-semibold">
            Predicted from the job description
          </h2>
          <p className="text-sm text-muted-foreground">
            Written by AI for you and can be wrong. No company is known to have asked them. Only you see them; we do not
            save them, and this browser keeps the latest set, so copy what you want to keep.
          </p>
          <PredictedList items={result.predicted} />
        </section>
      ) : null}

      {result.matched.length > 0 ? (
        <section aria-labelledby="matched-heading" className="space-y-3">
          <h2 id="matched-heading" className="text-lg font-semibold">
            Matched to the job description
          </h2>
          <p className="text-sm text-muted-foreground">
            Practice questions written by WorkGraph or taken from public projects, picked for the skills above. No company is known to have asked them.
          </p>
          <ul className="divide-y divide-hairline border-y border-hairline">
            {result.matched.map((question) => (
              <li key={question.id}>
                <Link
                  href={`/interview-vault/questions/${question.id}`}
                  prefetch={false}
                  // A new tab keeps this list.
                  target="_blank"
                  className="flex flex-col gap-1 px-2 py-3 hover:bg-surface-sunken focus-visible:outline-2"
                >
                  <span className="break-words font-medium">{question.title}</span>
                  <span className="text-sm text-muted-foreground">
                    {[question.round, question.topic, question.freeToRead ? "Free to read" : null, question.source && `Source: ${question.source}`]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {none && !note ? <p className="text-sm text-muted-foreground">No questions matched. Paste more of the posting.</p> : null}

      {result.earlier.length > 0 ? (
        <details>
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm underline">
            Predicted questions from your earlier searches ({result.earlier.length})
          </summary>
          <PredictedList items={result.earlier} />
        </details>
      ) : null}

      {result.freeLeft !== null ? (
        <p className="text-sm text-muted-foreground">Free full questions left this month: {result.freeLeft}.</p>
      ) : null}
    </div>
  );
}

export function JobMatchForm({ userId, scope, initialText }: { userId: string; scope: string; initialText: string }) {
  const [text, setText] = useState(initialText);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [latest, setResult] = useState<Kept | null>(null);
  const key = storageKey(userId, scope);
  // Null on the server, so the saved set appears after hydration.
  const saved = useSyncExternalStore(noSubscribe, () => readSaved(key), () => null);
  const restored = useMemo(() => parseSaved(saved), [saved]);
  const result = latest ?? restored;

  async function send(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/questions/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobDescription: text }),
      });
      const json = (await response.json().catch(() => null)) as Reply | null;
      if (!json?.ok || !isResult(json)) {
        setError(json?.error ?? "Could not get questions. Try again shortly.");
        return;
      }
      const next = keep(json, result);
      setResult(next);
      try {
        window.localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // Full or blocked storage: the result still shows.
      }
    } catch {
      setError("Network problem. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className={cn(
        "grid items-start gap-6",
        result ? "lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-8" : "max-w-2xl",
      )}
    >
      <form onSubmit={send} className={cn("space-y-2", result && "lg:sticky lg:top-20")}>
        <label htmlFor="job-description" className="block font-medium">
          Job description
        </label>
        <p id="job-description-help" className="text-sm text-muted-foreground">
          Paste the whole posting, for any technical job. We do not save it. When our question bank does not cover the job,
          the text (email addresses, phone numbers and links removed) is sent to our AI provider (Groq) to write predicted
          questions, and on a free account each of those counts as one of your 5 full questions a month.
        </p>
        <Textarea
          id="job-description"
          aria-describedby="job-description-help"
          rows={10}
          // A long posting scrolls inside the box instead of pushing the questions off screen.
          className="max-h-80 overflow-y-auto"
          maxLength={JD_MAX}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <Button type="submit" className="min-h-11" disabled={busy || text.trim().length < JD_MIN}>
          {busy ? "Finding questions..." : "Find questions"}
        </Button>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </form>
      <div role="status" className="min-w-0">{result ? <Results result={result} /> : null}</div>
    </div>
  );
}
