import type { Metadata } from "next";

import { UNSUBSCRIBE_TOKEN } from "@/lib/growth/reminders";
import { supabaseReminderStore } from "@/lib/growth/reminder-store";
import { logRouteError } from "@/lib/security/log";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Interview reminders | WorkGraph",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ done?: string }> };

/** Opening the link changes nothing (mail scanners open links); the button does. */
export default async function UnsubscribePage({ params, searchParams }: Props) {
  const { token } = await params;
  const { done } = await searchParams;
  let state: "on" | "off" | "unknown" = "unknown";
  if (UNSUBSCRIBE_TOKEN.test(token)) {
    try {
      state = await supabaseReminderStore.tokenState(token);
    } catch (error) {
      logRouteError("unsubscribe/page", error);
    }
  }

  return (
    <main id="main-content" className="mx-auto max-w-lg space-y-4 px-4 py-16">
      <h1 className="text-2xl font-semibold">Interview reminders</h1>
      {state === "unknown" ? (
        <p>This link is not valid. If you still get reminders you do not want, turn them off in your Countdown page.</p>
      ) : state === "off" ? (
        <p>{done ? "Done. You will not get more reminder emails." : "Reminder emails are already off for this account."}</p>
      ) : (
        <form method="post" action={`/api/reminders/unsubscribe/${token}`} className="space-y-3">
          <p>You asked WorkGraph to email you before an interview. Stop those emails?</p>
          <button type="submit" className="rounded-lg bg-primary px-4 py-2 text-primary-foreground">
            Stop reminder emails
          </button>
        </form>
      )}
    </main>
  );
}
