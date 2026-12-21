"use client";

import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { TAKEDOWN_REASONS, TAKEDOWN_REASON_NAMES } from "@/lib/questions/contribute";

export function TakedownForm({ questionId }: { questionId: string | null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/takedown", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionId,
          reason: form.get("reason"),
          details: form.get("details"),
          email: form.get("email"),
          website: form.get("website"),
        }),
      });
      const json = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (response.ok && json?.ok) setSent(true);
      else setError(json?.error ?? "Could not send this. Email us instead.");
    } catch {
      setError("Network problem. Nothing was sent.");
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <p role="status" className="rounded-xl border bg-card p-5">
        We have your request. We will reply by email.
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="reason">What is wrong?</Label>
        <select id="reason" name="reason" className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm">
          {TAKEDOWN_REASONS.map((value) => (
            <option key={value} value={value}>
              {TAKEDOWN_REASON_NAMES[value]}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="details">What should be removed or corrected, and why?</Label>
        <Textarea id="details" name="details" required minLength={10} maxLength={4000} rows={5} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="email">Your email, so we can reply</Label>
        <Input id="email" name="email" type="email" required maxLength={200} autoComplete="email" />
      </div>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={busy}>
        {busy ? "Sending..." : "Send request"}
      </Button>
    </form>
  );
}
