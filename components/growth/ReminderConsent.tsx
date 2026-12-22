"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";

/**
 * Opt-in for interview reminder emails. Off until the person turns it on; the wording says what is
 * sent, to which address, and how to stop.
 */
export function ReminderConsent({ initiallyOn }: { initiallyOn: boolean }) {
  const [on, setOn] = useState(initiallyOn);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function change(next: boolean) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/reminders/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: next }),
      });
      const json = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (response.ok && json?.ok) setOn(next);
      else setError(json?.error ?? "That did not work. Try again shortly.");
    } catch {
      setError("Network problem. Nothing was changed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="reminder-consent" className="mt-4 max-w-3xl rounded-xl border bg-card p-4">
      <h2 id="reminder-consent" className="text-base font-semibold">Email reminders</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {on
          ? "On. We email your account address 3 days and 1 day before an interview date in your tracker. Each email has a link to stop them."
          : "Off. Turn on to get one email 3 days and one the day before an interview date in your tracker, sent to your account email. Nothing else, and you can stop any time."}
      </p>
      <Button className="mt-3" type="button" variant={on ? "outline" : "default"} disabled={busy} onClick={() => change(!on)}>
        {on ? "Turn off reminders" : "Email me reminders"}
      </Button>
      {error ? <p role="alert" className="mt-2 text-sm text-destructive">{error}</p> : null}
    </section>
  );
}
