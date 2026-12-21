"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { useAdminAction, type ActionFeedback } from "@/components/admin/useAdminAction";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RESULT_NAMES, RISK_NAMES, TAKEDOWN_REASON_NAMES, type DebriefResult, type TakedownReason } from "@/lib/questions/contribute";
import type { OpenTakedown, PendingSubmission } from "@/lib/questions/review-store";
import { DIFFICULTIES, DIFFICULTY_NAMES, ROUNDS, ROUND_NAMES } from "@/lib/questions/taxonomy";

const URL_PATH = "/api/admin/debriefs";
const SELECT_CLASS = "h-11 rounded-md border border-input bg-background px-3 text-sm";

function Feedback({ feedback }: { feedback: ActionFeedback }) {
  if (feedback.kind === "idle") return null;
  return (
    <p role="status" className={feedback.kind === "error" ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
      {feedback.message}
    </p>
  );
}

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
}

export function DebriefCard({
  submission,
  companies,
}: {
  submission: PendingSubmission;
  companies: { slug: string; name: string }[];
}) {
  const { submit, busy, feedback } = useAdminAction(URL_PATH);
  const [note, setNote] = useState("");
  const known = companies.find((item) => item.name.toLowerCase() === submission.company_name.toLowerCase());
  const id = submission.id;

  async function approve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const items = submission.tidied
      .map((item, index) => ({
        keep: form.get(`keep-${index}`) === "on",
        title: form.get(`title-${index}`),
        body: form.get(`body-${index}`),
        round: form.get(`round-${index}`),
        topic: form.get(`topic-${index}`),
        difficulty: form.get(`difficulty-${index}`),
      }))
      .filter((item) => item.keep)
      .map(({ keep: _keep, ...item }) => item);
    await submit(
      {
        action: "approve_debrief",
        id,
        companySlug: form.get("companySlug"),
        companyName: form.get("companyName"),
        role: form.get("role"),
        items,
      },
      "Published.",
    );
  }

  return (
    <article className="space-y-3 rounded-xl border bg-card p-4">
      <header className="space-y-1">
        <h3 className="font-semibold">
          {submission.company_name} · {submission.role}
        </h3>
        <p className="text-sm text-muted-foreground">
          Interview {submission.interview_month.slice(0, 7)}
          {submission.result ? ` · ${RESULT_NAMES[submission.result as DebriefResult]}` : ""} · sent{" "}
          {submission.created_at.slice(0, 10)}
        </p>
        {submission.risk_flags.length > 0 ? (
          <ul className="list-disc pl-5 text-sm text-destructive">
            {submission.risk_flags.map((flag) => (
              <li key={flag}>{RISK_NAMES[flag] ?? flag}</li>
            ))}
          </ul>
        ) : null}
      </header>

      <form onSubmit={approve} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor={`role-${id}`}>Role (published)</Label>
            <Input id={`role-${id}`} name="role" defaultValue={submission.role} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`name-${id}`}>Company name</Label>
            <Input id={`name-${id}`} name="companyName" defaultValue={known?.name ?? submission.company_name} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`slug-${id}`}>Company page address</Label>
            <Input id={`slug-${id}`} name="companySlug" defaultValue={known?.slug ?? slugify(submission.company_name)} required />
          </div>
        </div>
        {submission.tidied.map((item, index) => (
          <fieldset key={index} className="space-y-2 rounded-lg border p-3">
            <legend className="px-1 text-sm font-medium">Question {index + 1}</legend>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name={`keep-${index}`} defaultChecked /> Publish this one
            </label>
            <p className="text-sm text-muted-foreground">Written: {submission.items[index]?.text}</p>
            <Input name={`title-${index}`} aria-label="Public title" defaultValue={item.title} />
            <Textarea name={`body-${index}`} aria-label="Question text" defaultValue={item.text} rows={3} />
            <div className="flex flex-wrap gap-2">
              <select name={`round-${index}`} aria-label="Round" defaultValue={item.round} className={SELECT_CLASS}>
                {ROUNDS.map((round) => (
                  <option key={round} value={round}>
                    {ROUND_NAMES[round]}
                  </option>
                ))}
              </select>
              <Input name={`topic-${index}`} aria-label="Topic" defaultValue={item.topic} className="max-w-52" />
              <select name={`difficulty-${index}`} aria-label="Difficulty" defaultValue={item.difficulty} className={SELECT_CLASS}>
                {DIFFICULTIES.map((difficulty) => (
                  <option key={difficulty} value={difficulty}>
                    {DIFFICULTY_NAMES[difficulty]}
                  </option>
                ))}
              </select>
            </div>
          </fieldset>
        ))}
        <Button type="submit" disabled={busy}>
          Approve and publish
        </Button>
      </form>

      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label="Reason for rejecting (staff only)"
          placeholder="Reason for rejecting (staff only)"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={500}
          className="max-w-sm"
        />
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => void submit({ action: "reject_debrief", id, note }, "Rejected.")}
        >
          Reject
        </Button>
      </div>
      <Feedback feedback={feedback} />
    </article>
  );
}

export function TakedownCard({ request }: { request: OpenTakedown }) {
  const { submit, busy, feedback } = useAdminAction(URL_PATH);
  const [hide, setHide] = useState(Boolean(request.question_id));
  const [note, setNote] = useState("");
  const close = (outcome: "resolved" | "dismissed") =>
    submit(
      { action: "close_takedown", id: request.id, outcome, hideQuestion: outcome === "resolved" && hide, note },
      "Saved. Reply to the sender by email.",
    );

  return (
    <article className="space-y-2 rounded-xl border bg-card p-4 text-sm">
      <p className="font-medium">{TAKEDOWN_REASON_NAMES[request.reason as TakedownReason] ?? request.reason}</p>
      <p className="whitespace-pre-wrap">{request.details}</p>
      <p className="text-muted-foreground">
        {request.contact_email} · {request.created_at.slice(0, 10)}
      </p>
      {request.question_id ? (
        <>
          <Link href={`/admin/questions/${request.question_id}`} className="underline">
            Open the question
          </Link>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={hide} onChange={(event) => setHide(event.target.checked)} /> Unpublish it when
            resolving
          </label>
        </>
      ) : null}
      <Input aria-label="Note (staff only)" placeholder="Note (staff only)" value={note} onChange={(event) => setNote(event.target.value)} />
      <div className="flex gap-2">
        <Button type="button" disabled={busy} onClick={() => void close("resolved")}>
          Resolve
        </Button>
        <Button type="button" variant="outline" disabled={busy} onClick={() => void close("dismissed")}>
          Dismiss
        </Button>
      </div>
      <Feedback feedback={feedback} />
    </article>
  );
}

export function SightingRow({ questionId, title, count }: { questionId: string; title: string; count: number }) {
  const { submit, busy, feedback } = useAdminAction(URL_PATH);
  const review = (approve: boolean) =>
    submit({ action: "review_sightings", questionId, approve }, approve ? "Counted." : "Ignored.");
  return (
    <div className="space-y-2 rounded-xl border p-3 text-sm">
      <p>
        {title} <span className="text-muted-foreground">({count})</span>
      </p>
      <div className="flex gap-2">
        <Button type="button" size="sm" disabled={busy} onClick={() => void review(true)}>
          Count them
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void review(false)}>
          Ignore
        </Button>
      </div>
      <Feedback feedback={feedback} />
    </div>
  );
}

export function CompanyRequests({ requests }: { requests: { name: string; count: number }[] }) {
  return (
    <section aria-labelledby="requests" className="space-y-2">
      <h2 id="requests" className="text-lg font-semibold">
        Companies people asked for
      </h2>
      {requests.length === 0 ? <p className="text-sm">No requests yet.</p> : null}
      <ul className="text-sm">
        {requests.map((request) => (
          <li key={request.name}>
            {request.name}: {request.count}
          </li>
        ))}
      </ul>
    </section>
  );
}
