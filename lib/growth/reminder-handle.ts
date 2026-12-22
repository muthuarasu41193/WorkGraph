/**
 * Reminder emails: the consent switch, the unsubscribe link and the daily sender.
 * Nothing is sent unless REMINDER_EMAILS_ENABLED=true and the person said yes.
 */
import { timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";
import { z } from "zod";

import { isSameOrigin } from "@/lib/admin/route-helpers";
import { getSessionUser, type SessionUser } from "@/lib/auth/session-server";
import { getAppBaseUrl, sendWorkgraphEmail, type SendEmailInput, type SendEmailResult } from "@/lib/email/workgraph-mail";
import { checkRateLimit, clientIp } from "@/lib/hidden-opportunities/rate-limit";
import { logRouteError } from "@/lib/security/log";

import { remindersEnabled } from "./flags";
import {
  buildReminderEmail,
  dueReminders,
  MAX_REMINDERS_PER_RUN,
  UNSUBSCRIBE_TOKEN,
} from "./reminders";
import { supabaseReminderStore, type ReminderStore } from "./reminder-store";

export type ReminderDeps = {
  store?: ReminderStore;
  getUser?: () => Promise<Pick<SessionUser, "id"> | null>;
  rateLimit?: typeof checkRateLimit;
  ip?: typeof clientIp;
  enabled?: boolean;
  send?: (input: SendEmailInput) => Promise<SendEmailResult>;
  baseUrl?: string;
  now?: Date;
};

function answer(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}
const fail = (status: number, error: string) => answer({ ok: false, error }, status);

const consentSchema = z.object({ enabled: z.boolean() }).strict();

/** Yes or no to reminders. Turning on is the consent; the form says what is sent and how to stop. */
export async function handleReminderConsent(request: Request, deps: ReminderDeps = {}): Promise<NextResponse> {
  try {
    if (!isSameOrigin(request)) return fail(403, "Not allowed.");
    if (!(deps.enabled ?? remindersEnabled())) return fail(404, "Not available.");
    const user = await (deps.getUser ?? getSessionUser)();
    if (!user) return fail(401, "Sign in to set reminders.");
    const rate = (deps.rateLimit ?? checkRateLimit)(`reminder-consent:${user.id}`, { limit: 20, windowMs: 60_000 });
    if (!rate.allowed) return fail(429, "Too many requests. Wait a minute and try again.");
    const parsed = consentSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail(400, "Send enabled as true or false.");
    await (deps.store ?? supabaseReminderStore).setConsent(user.id, parsed.data.enabled);
    return answer({ ok: true, enabled: parsed.data.enabled }, 200);
  } catch (error) {
    logRouteError("reminders/consent", error);
    return fail(500, "Could not save that. Try again shortly.");
  }
}

/**
 * Unsubscribe by the secret in the email link. It works with no sign-in and stays open even when
 * the flag is off, so nobody can be stuck on a list. Forms get a redirect, mail apps get a 200.
 */
export async function handleUnsubscribe(request: Request, token: string, deps: ReminderDeps = {}): Promise<NextResponse> {
  try {
    if (!UNSUBSCRIBE_TOKEN.test(token)) return fail(404, "This link is not valid.");
    const rate = (deps.rateLimit ?? checkRateLimit)(`unsubscribe:${(deps.ip ?? clientIp)(request)}`, { limit: 30, windowMs: 60_000 });
    if (!rate.allowed) return fail(429, "Too many requests. Wait a minute and try again.");
    const found = await (deps.store ?? supabaseReminderStore).unsubscribe(token);
    if (!found) return fail(404, "This link is not valid.");
    const oneClick = (await request.text().catch(() => "")).includes("List-Unsubscribe=One-Click");
    if (oneClick) return answer({ ok: true }, 200);
    return NextResponse.redirect(new URL(`/unsubscribe/${token}?done=1`, request.url), 303);
  } catch (error) {
    logRouteError("reminders/unsubscribe", error);
    return fail(500, "Could not do that. Try again shortly.");
  }
}

function indiaToday(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function cronAuthorized(request: Request, secret = process.env.CRON_SECRET): boolean {
  const expected = secret?.trim();
  const header = request.headers.get("authorization") ?? "";
  if (!expected || !header.toLowerCase().startsWith("bearer ")) return false;
  const given = Buffer.from(header.slice(7).trim());
  const wanted = Buffer.from(expected);
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

export type ReminderRun = { skipped?: "disabled"; due: number; sent: number; failed: number };

/** One daily pass. The send is claimed first, so a retry or an overlapping run never mails twice. */
export async function runReminders(deps: ReminderDeps = {}): Promise<ReminderRun> {
  if (!(deps.enabled ?? remindersEnabled())) return { skipped: "disabled", due: 0, sent: 0, failed: 0 };
  const store = deps.store ?? supabaseReminderStore;
  const send = deps.send ?? sendWorkgraphEmail;
  const baseUrl = (deps.baseUrl ?? getAppBaseUrl()).replace(/\/$/, "");
  const interviews = await store.listDue(indiaToday(deps.now ?? new Date()));
  const tokens = new Map(interviews.map((row) => [row.id, row.token]));
  const due = dueReminders(interviews, indiaToday(deps.now ?? new Date())).slice(0, MAX_REMINDERS_PER_RUN);

  let sent = 0;
  let failed = 0;
  for (const reminder of due) {
    const token = tokens.get(reminder.id) ?? "";
    let claimed = false;
    try {
      claimed = await store.claimSend(reminder.userId, reminder.id, reminder.daysBefore);
      if (!claimed) continue;
      const to = await store.email(reminder.userId);
      if (!to) throw new Error("no_email");
      const email = buildReminderEmail({
        reminder,
        planUrl: `${baseUrl}/prep-pack/countdown?application=${encodeURIComponent(reminder.id)}`,
        unsubscribeUrl: `${baseUrl}/unsubscribe/${token}`,
        unsubscribePostUrl: `${baseUrl}/api/reminders/unsubscribe/${token}`,
      });
      const result = await send({ to, ...email });
      if (!result.ok) throw new Error("send_failed");
      sent += 1;
    } catch (error) {
      failed += 1;
      logRouteError("reminders/run", error);
      // A reminder that did not go out is tried again on the next run.
      if (claimed) await store.releaseSend(reminder.userId, reminder.id, reminder.daysBefore);
    }
  }
  return { due: due.length, sent, failed };
}
