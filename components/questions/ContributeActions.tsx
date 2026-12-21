"use client";

import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Result = { ok: boolean; message: string };

async function post(url: string, body: unknown, done: string): Promise<Result> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    return response.ok && json?.ok
      ? { ok: true, message: done }
      : { ok: false, message: json?.error ?? "That did not work. Try again shortly." };
  } catch {
    return { ok: false, message: "Network problem. Nothing was saved." };
  }
}

function Message({ result }: { result: Result | null }) {
  if (!result) return null;
  return (
    <p role="status" className={result.ok ? "text-sm text-muted-foreground" : "text-sm text-destructive"}>
      {result.message}
    </p>
  );
}

/** "I got this too" on a reported question. */
export function SightingButton({ questionId }: { questionId: string }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="outline"
        disabled={busy || result?.ok}
        onClick={async () => {
          setBusy(true);
          setResult(await post(`/api/questions/${questionId}/sighting`, {}, "Noted. It counts once we have checked it."));
          setBusy(false);
        }}
      >
        I got this too
      </Button>
      <Message result={result} />
    </div>
  );
}

export function CompanyRequestForm() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    const sent = await post(
      "/api/questions/company-request",
      { company: new FormData(form).get("company") },
      "Thank you. We use these requests to decide what to cover next.",
    );
    setResult(sent);
    if (sent.ok) form.reset();
    setBusy(false);
  }

  return (
    <form onSubmit={onSubmit} className="space-y-2 rounded-xl border p-4">
      <Label htmlFor="request-company">Company not here? Request it</Label>
      <div className="flex flex-wrap gap-2">
        <Input id="request-company" name="company" required minLength={2} maxLength={80} className="max-w-xs" />
        <Button type="submit" variant="outline" disabled={busy}>
          Request
        </Button>
      </div>
      <Message result={result} />
    </form>
  );
}
