/** Database side of reminder emails. Server-only, service role. A missing table reads as "not set up yet". */
import { isMissingRelationError } from "@/lib/db/missing-relation";
import { logRouteError } from "@/lib/security/log";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

import { MAX_REMINDERS_PER_RUN, REMINDER_DAYS_BEFORE, type InterviewRow } from "./reminders";
import { addDaysDateOnly } from "@/lib/applications-followup";

const USER_CHUNK = 100;
const CONSENT_READ_CAP = 5000;

export type ReminderPref = { enabled: boolean };
export type ConsentedInterview = InterviewRow & { token: string };

export type ReminderStore = {
  /** null when the person never answered, or the tables are missing. */
  getPref(userId: string): Promise<ReminderPref | null>;
  setConsent(userId: string, enabled: boolean): Promise<void>;
  /** Turns reminders off for the owner of this token. False when no such token. */
  unsubscribe(token: string): Promise<boolean>;
  tokenState(token: string): Promise<"on" | "off" | "unknown">;
  /** Interviews on the target dates of people who said yes. */
  listDue(today: string): Promise<ConsentedInterview[]>;
  /** True the first time for this reminder; false when it was already claimed. */
  claimSend(userId: string, applicationId: string, daysBefore: number): Promise<boolean>;
  releaseSend(userId: string, applicationId: string, daysBefore: number): Promise<void>;
  email(userId: string): Promise<string | null>;
};

function requireAdmin() {
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("reminders_unavailable");
  return admin;
}

/** Reads treat missing tables as empty; writes surface every error. */
function readOrEmpty<T>(error: unknown, route: string, empty: T): T {
  if (!isMissingRelationError(error)) logRouteError(route, error);
  return empty;
}

export const supabaseReminderStore: ReminderStore = {
  async getPref(userId) {
    const { data, error } = await requireAdmin().from("reminder_prefs").select("enabled").eq("user_id", userId).maybeSingle();
    if (error) return readOrEmpty(error, "reminders/pref", null);
    return data ? { enabled: Boolean(data.enabled) } : null;
  },

  async setConsent(userId, enabled) {
    const { error } = await requireAdmin()
      .from("reminder_prefs")
      .upsert(
        { user_id: userId, enabled, consented_at: enabled ? new Date().toISOString() : null, updated_at: new Date().toISOString() },
        { onConflict: "user_id" },
      );
    if (error) throw error;
  },

  async unsubscribe(token) {
    const { data, error } = await requireAdmin()
      .from("reminder_prefs")
      .update({ enabled: false, updated_at: new Date().toISOString() })
      .eq("unsubscribe_token", token)
      .select("user_id");
    if (error) throw error;
    return (data ?? []).length > 0;
  },

  async tokenState(token) {
    const { data, error } = await requireAdmin().from("reminder_prefs").select("enabled").eq("unsubscribe_token", token).maybeSingle();
    if (error) return readOrEmpty(error, "reminders/token", "unknown" as const);
    if (!data) return "unknown";
    return data.enabled ? "on" : "off";
  },

  async listDue(today) {
    const admin = requireAdmin();
    const consented = await admin.from("reminder_prefs").select("user_id, unsubscribe_token").eq("enabled", true).limit(CONSENT_READ_CAP);
    if (consented.error) return readOrEmpty(consented.error, "reminders/consented", []);
    const tokens = new Map((consented.data ?? []).map((row) => [String(row.user_id), String(row.unsubscribe_token)]));
    if (tokens.size === 0) return [];

    const dates = REMINDER_DAYS_BEFORE.map((days) => addDaysDateOnly(today, days));
    const interviews: ConsentedInterview[] = [];
    const ids = [...tokens.keys()];
    // Ask only about people who said yes, in chunks, so other people's rows never crowd them out.
    for (let from = 0; from < ids.length && interviews.length < MAX_REMINDERS_PER_RUN; from += USER_CHUNK) {
      const { data, error } = await admin
        .from("applications")
        .select("id, user_id, company, role, next_step_date")
        .eq("status", "interview")
        .in("next_step_date", dates)
        .in("user_id", ids.slice(from, from + USER_CHUNK))
        .limit(MAX_REMINDERS_PER_RUN);
      if (error) return readOrEmpty(error, "reminders/interviews", interviews);
      for (const row of data ?? []) {
        const token = tokens.get(String(row.user_id));
        if (!token || !row.next_step_date) continue;
        interviews.push({
          id: String(row.id),
          userId: String(row.user_id),
          company: String(row.company ?? ""),
          role: String(row.role ?? ""),
          nextStepDate: String(row.next_step_date).slice(0, 10),
          token,
        });
      }
    }
    if (ids.length >= CONSENT_READ_CAP) logRouteError("reminders/consent-cap", new Error("cap_reached"));
    return interviews;
  },

  async claimSend(userId, applicationId, daysBefore) {
    const { data, error } = await requireAdmin()
      .from("reminder_sends")
      .upsert({ user_id: userId, application_id: applicationId, days_before: daysBefore }, { onConflict: "user_id,application_id,days_before", ignoreDuplicates: true })
      .select("user_id");
    if (error) throw error;
    return (data ?? []).length > 0;
  },

  async releaseSend(userId, applicationId, daysBefore) {
    const { error } = await requireAdmin()
      .from("reminder_sends")
      .delete()
      .eq("user_id", userId)
      .eq("application_id", applicationId)
      .eq("days_before", daysBefore);
    if (error) logRouteError("reminders/release", error);
  },

  async email(userId) {
    const { data, error } = await requireAdmin().auth.admin.getUserById(userId);
    if (error) {
      logRouteError("reminders/email", error);
      return null;
    }
    // An address nobody has confirmed could belong to someone else.
    return data.user?.email_confirmed_at ? (data.user.email ?? null) : null;
  },
};

/** The consent form shows only once the tables exist. */
export async function remindersAvailable(): Promise<boolean> {
  const admin = createSupabaseAdminClient();
  if (!admin) return false;
  const { error } = await admin.from("reminder_prefs").select("user_id").limit(1);
  if (error) {
    if (!isMissingRelationError(error)) logRouteError("reminders/available", error);
    return false;
  }
  return true;
}
