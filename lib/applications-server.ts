import { cookies } from "next/headers";
import { getSessionUser } from "@/lib/auth/session-server";
import {
  appendTimelineEvent,
  APPLICATION_STATUS_LABELS,
  buildInitialTimeline,
  isApplicationStatus,
  mapApplicationRow,
  type Application,
  type ApplicationInsert,
  type ApplicationStatus,
  type ApplicationTimelineEvent,
  type ApplicationUpdate,
} from "@/lib/applications";
import { applyMarkFollowedUp, defaultNextStepOnCreate } from "@/lib/applications-followup";
import { recordEvent } from "@/lib/metrics/record";
import { createServerSupabaseClient } from "@/lib/supabase";
import { supabaseConfigured } from "@/lib/supabase-enabled";

export class ApplicationsApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function requireUser() {
  const user = await getSessionUser();
  if (!user) throw new ApplicationsApiError("Unauthorized", 401);
  if (!supabaseConfigured()) {
    throw new ApplicationsApiError("Supabase is not configured", 503);
  }
  const supabase = createServerSupabaseClient(await cookies());
  return { user, supabase };
}

export async function listApplicationsForUser(): Promise<Application[]> {
  const { user, supabase } = await requireUser();
  const { data, error } = await supabase
    .from("applications")
    .select("*")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false });

  if (error) throw new ApplicationsApiError("Could not load applications. Please try again.", 500);
  return (data ?? []).map((row) => mapApplicationRow(row as Record<string, unknown>));
}

export async function createApplicationForUser(input: ApplicationInsert): Promise<Application> {
  const { user, supabase } = await requireUser();

  const company = input.company?.trim();
  const role = input.role?.trim();
  if (!company || !role) {
    throw new ApplicationsApiError("Company and role are required", 400);
  }

  const status: ApplicationStatus = input.status && isApplicationStatus(input.status) ? input.status : "applied";
  const applied_date = input.applied_date ?? new Date().toISOString().slice(0, 10);
  const timeline = buildInitialTimeline(status, applied_date);
  const followUpDefaults = defaultNextStepOnCreate(applied_date, input.next_step, input.next_step_date);

  const { data, error } = await supabase
    .from("applications")
    .insert({
      user_id: user.id,
      company,
      role,
      status,
      applied_date,
      job_url: input.job_url?.trim() || null,
      notes: input.notes?.trim() || null,
      salary_offered: input.salary_offered?.trim() || null,
      contact_person: input.contact_person?.trim() || null,
      next_step: followUpDefaults.next_step,
      next_step_date: followUpDefaults.next_step_date,
      timeline,
      job_id: input.job_id?.trim() || null,
      resume_document_id: input.resume_document_id ?? null,
    })
    .select("*")
    .single();

  if (error) throw new ApplicationsApiError("Could not create application. Please try again.", 500);
  await recordEvent("application_added", user.id, { status });
  return mapApplicationRow(data as Record<string, unknown>);
}

export type ApplicationUpdateInput = ApplicationUpdate & {
  /** When true, append a follow_up timeline entry and reschedule (or stop) the next nudge. */
  mark_followed_up?: boolean;
};

export async function updateApplicationForUser(
  id: string,
  patch: ApplicationUpdateInput,
): Promise<Application> {
  const { user, supabase } = await requireUser();

  const { data: existing, error: fetchError } = await supabase
    .from("applications")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (fetchError) throw new ApplicationsApiError("Could not load application. Please try again.", 500);
  if (!existing) throw new ApplicationsApiError("Application not found", 404);

  const current = mapApplicationRow(existing as Record<string, unknown>);
  let timeline: ApplicationTimelineEvent[] = current.timeline;

  const updates: Record<string, unknown> = {};

  if (patch.company !== undefined) updates.company = patch.company.trim();
  if (patch.role !== undefined) updates.role = patch.role.trim();
  if (patch.applied_date !== undefined) updates.applied_date = patch.applied_date;
  if (patch.job_url !== undefined) updates.job_url = patch.job_url?.trim() || null;
  if (patch.notes !== undefined) updates.notes = patch.notes?.trim() || null;
  if (patch.salary_offered !== undefined) updates.salary_offered = patch.salary_offered?.trim() || null;
  if (patch.contact_person !== undefined) updates.contact_person = patch.contact_person?.trim() || null;
  if (patch.next_step !== undefined) updates.next_step = patch.next_step?.trim() || null;
  if (patch.next_step_date !== undefined) updates.next_step_date = patch.next_step_date || null;
  if (patch.resume_document_id !== undefined) updates.resume_document_id = patch.resume_document_id;

  if (patch.status !== undefined) {
    if (!isApplicationStatus(patch.status)) {
      throw new ApplicationsApiError("Invalid status", 400);
    }
    updates.status = patch.status;
    // Applying for a saved job starts the clock today, not on the day it was saved.
    if (current.status === "saved" && patch.status === "applied" && patch.applied_date === undefined) {
      updates.applied_date = new Date().toISOString().slice(0, 10);
    }
    if (patch.status !== current.status) {
      timeline = appendTimelineEvent(timeline, {
        type: "status_change",
        status: patch.status,
        label: `Moved to ${APPLICATION_STATUS_LABELS[patch.status]}`,
        at: new Date().toISOString(),
      });
      updates.timeline = timeline;
    }
  }

  if (patch.notes !== undefined && patch.notes?.trim() && patch.notes.trim() !== current.notes) {
    timeline = appendTimelineEvent(timeline, {
      type: "note",
      label: "Notes updated",
      at: new Date().toISOString(),
    });
    updates.timeline = timeline;
  }

  if (patch.mark_followed_up === true) {
    const marked = applyMarkFollowedUp({ ...current, timeline });
    timeline = marked.timeline;
    updates.timeline = timeline;
    updates.next_step = marked.next_step;
    updates.next_step_date = marked.next_step_date;
  }

  const { data, error } = await supabase
    .from("applications")
    .update(updates)
    .eq("id", id)
    .eq("user_id", user.id)
    .select("*")
    .single();

  if (error) throw new ApplicationsApiError("Could not update application. Please try again.", 500);
  if (patch.mark_followed_up === true) {
    await recordEvent("follow_up_marked", user.id);
  }
  return mapApplicationRow(data as Record<string, unknown>);
}

export async function deleteApplicationForUser(id: string): Promise<void> {
  const { user, supabase } = await requireUser();
  const { error } = await supabase.from("applications").delete().eq("id", id).eq("user_id", user.id);
  if (error) throw new ApplicationsApiError("Could not delete application. Please try again.", 500);
}
