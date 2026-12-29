"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  DEBRIEF_ATTESTATION,
  DEBRIEF_ATTESTATION_VERSION,
  LINE_MAX,
  MAX_LINES,
  RESULTS,
  RESULT_NAMES,
  TOPIC_CHOICES,
} from "@/lib/questions/contribute";
import {
  DRIVE_NAMES,
  DRIVE_TYPES,
  EXPERIENCE_LEVELS,
  EXPERIENCE_NAMES,
  ROUNDS,
  ROUND_NAMES,
  type Round,
} from "@/lib/questions/taxonomy";

const SELECT_CLASS = "h-11 w-full rounded-md border border-input bg-background px-3 text-sm";

type Line = { key: number; round: Round; topic: string; text: string };

function Chips<T extends string>(props: {
  legend: string;
  options: readonly T[];
  names: (value: T) => string;
  picked: readonly T[];
  onToggle: (value: T) => void;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{props.legend}</legend>
      <div className="flex flex-wrap gap-2">
        {props.options.map((option) => {
          const on = props.picked.includes(option);
          return (
            <button
              key={option}
              type="button"
              aria-pressed={on}
              onClick={() => props.onToggle(option)}
              className={`min-h-11 rounded-control border px-4 text-sm ${on ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
            >
              {props.names(option)}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

const toggle = <T,>(list: readonly T[], value: T): T[] =>
  list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

export function DebriefForm({ company, role, month }: { company: string; role: string; month: string }) {
  const [rounds, setRounds] = useState<Round[]>([]);
  const [topics, setTopics] = useState<string[]>([]);
  const [lines, setLines] = useState<Line[]>([{ key: 1, round: "technical", topic: "", text: "" }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const roundChoices: readonly Round[] = rounds.length ? ROUNDS.filter((round) => rounds.includes(round)) : ROUNDS;
  const topicChoices: readonly string[] = topics.length ? topics : TOPIC_CHOICES;

  const change = (key: number, patch: Partial<Line>) =>
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));

  /** A choice that is no longer offered falls back to the first one shown. */
  const roundOf = (line: Line) => (roundChoices.includes(line.round) ? line.round : roundChoices[0]);
  const topicOf = (line: Line) => (topicChoices.includes(line.topic) ? line.topic : topicChoices[0]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/questions/debrief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company: form.get("company"),
          role: form.get("role"),
          month: form.get("month"),
          experienceLevel: form.get("experienceLevel"),
          driveType: form.get("driveType"),
          result: form.get("result") || null,
          lines: lines.map((line) => ({ round: roundOf(line), topic: topicOf(line), text: line.text })),
          attested: form.get("attested") === "on",
          attestationVersion: DEBRIEF_ATTESTATION_VERSION,
        }),
      });
      const json = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (response.ok && json?.ok) setSent(true);
      else setError(json?.error ?? "Could not send your report. Try again shortly.");
    } catch {
      setError("Network problem. Nothing was sent.");
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <section role="status" className="space-y-3 rounded-xl border bg-card p-5">
        <h2 className="text-lg font-semibold">Thank you. Your report is waiting for review.</h2>
        <p className="text-sm text-muted-foreground">
          A person checks every report. Nothing is published, and no reward is given, until it is approved.
        </p>
        <Link href="/interview-vault/questions" className="text-sm underline">
          Back to questions
        </Link>
      </section>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="company">Company</Label>
          <Input id="company" name="company" defaultValue={company} required maxLength={80} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="role">Role</Label>
          <Input id="role" name="role" defaultValue={role} required maxLength={80} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="month">Month of the interview</Label>
          <Input id="month" name="month" type="month" defaultValue={month} required placeholder="YYYY-MM" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="result">Result (optional)</Label>
          <select id="result" name="result" defaultValue="" className={SELECT_CLASS}>
            <option value="">Prefer not to say</option>
            {RESULTS.map((value) => (
              <option key={value} value={value}>
                {RESULT_NAMES[value]}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="experienceLevel">You applied as</Label>
          <select id="experienceLevel" name="experienceLevel" defaultValue="any" className={SELECT_CLASS}>
            {EXPERIENCE_LEVELS.map((value) => (
              <option key={value} value={value}>
                {value === "any" ? "Prefer not to say" : EXPERIENCE_NAMES[value]}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="driveType">How you applied</Label>
          <select id="driveType" name="driveType" defaultValue="any" className={SELECT_CLASS}>
            {DRIVE_TYPES.map((value) => (
              <option key={value} value={value}>
                {value === "any" ? "Prefer not to say" : DRIVE_NAMES[value]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <Chips
        legend="Which rounds did you have?"
        options={ROUNDS}
        names={(round) => ROUND_NAMES[round]}
        picked={rounds}
        onToggle={(round) => setRounds((current) => toggle(current, round))}
      />
      <Chips<string>
        legend="Which topics came up?"
        options={TOPIC_CHOICES}
        names={(topic) => topic}
        picked={topics}
        onToggle={(topic) => setTopics((current) => toggle(current, topic))}
      />

      <fieldset className="space-y-4">
        <legend className="text-sm font-medium">What were you asked? One question each, in your own words.</legend>
        <p className="text-sm text-muted-foreground">
          Leave out names, emails and project code names. Do not paste online test or take-home text.
        </p>
        {lines.map((line, index) => (
          <div key={line.key} className="space-y-2 rounded-xl border p-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <select
                aria-label={`Round for question ${index + 1}`}
                value={roundOf(line)}
                onChange={(event) => change(line.key, { round: event.target.value as Round })}
                className={SELECT_CLASS}
              >
                {roundChoices.map((round) => (
                  <option key={round} value={round}>
                    {ROUND_NAMES[round]}
                  </option>
                ))}
              </select>
              <select
                aria-label={`Topic for question ${index + 1}`}
                value={topicOf(line)}
                onChange={(event) => change(line.key, { topic: event.target.value })}
                className={SELECT_CLASS}
              >
                {topicChoices.map((topic) => (
                  <option key={topic} value={topic}>
                    {topic}
                  </option>
                ))}
              </select>
            </div>
            <Textarea
              aria-label={`Question ${index + 1}`}
              value={line.text}
              onChange={(event) => change(line.key, { text: event.target.value })}
              required
              minLength={10}
              maxLength={LINE_MAX}
              rows={2}
            />
            {lines.length > 1 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setLines((current) => current.filter((item) => item.key !== line.key))}
              >
                Remove question {index + 1}
              </Button>
            ) : null}
          </div>
        ))}
        {lines.length < MAX_LINES ? (
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              setLines((current) => [
                ...current,
                { ...current[current.length - 1], key: Math.max(...current.map((item) => item.key)) + 1, text: "" },
              ])
            }
          >
            Add another question
          </Button>
        ) : null}
      </fieldset>

      <div className="space-y-2 rounded-xl border p-4 text-sm">
        <ul className="list-disc space-y-1 pl-5">
          {DEBRIEF_ATTESTATION.map((statement) => (
            <li key={statement}>{statement}</li>
          ))}
        </ul>
        <p className="text-muted-foreground">
          An AI service tidies the wording and helps spot names before a person reads it. See the{" "}
          <Link href="/legal/privacy" className="underline">
            privacy notice
          </Link>
          .
        </p>
        <label className="flex min-h-11 items-center gap-3 font-medium">
          <input type="checkbox" name="attested" required className="h-5 w-5" />
          All of the above is true
        </label>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={busy}>
        {busy ? "Sending..." : "Send for review"}
      </Button>
    </form>
  );
}
