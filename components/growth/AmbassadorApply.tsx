"use client";

import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AmbassadorApply() {
  const [college, setCollege] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/ambassador/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ college, agreed }),
      });
      const json = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (response.ok && json?.ok) setMessage({ ok: true, text: "Thanks. We read every application. Reload this page to see its status." });
      else setMessage({ ok: false, text: json?.error ?? "That did not work. Try again shortly." });
    } catch {
      setMessage({ ok: false, text: "Network problem. Nothing was sent." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="max-w-md space-y-4">
      <div className="space-y-2">
        <Label htmlFor="ambassador-college">College name</Label>
        <Input id="ambassador-college" value={college} maxLength={120} required onChange={(event) => setCollege(event.target.value)} />
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} className="mt-1" />
        <span>
          I will only share my link honestly, and never offer or promise a job, a result, or a paid answer. I understand
          WorkGraph keeps my college name and the count of sign-ups from my link, and that nothing is promised in return.
        </span>
      </label>
      <Button type="submit" disabled={busy || !agreed || college.trim().length < 2}>
        Apply
      </Button>
      {message ? (
        <p role={message.ok ? "status" : "alert"} className={message.ok ? "text-sm text-muted-foreground" : "text-sm text-destructive"}>
          {message.text}
        </p>
      ) : null}
    </form>
  );
}
