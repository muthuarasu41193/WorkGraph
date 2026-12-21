/** Server-only reads for the Countdown page. Nothing is written here. */
import { cookies } from "next/headers";

import { mapApplicationRow, type Application } from "@/lib/applications";
import { fetchLiveJobByPublicId } from "@/lib/jobs-catalog";
import { logRouteError } from "@/lib/security/log";
import { createServerSupabaseClient } from "@/lib/supabase";
import { supabaseConfigured } from "@/lib/supabase-enabled";
import { uuidSchema } from "@/lib/validation/primitives";

import { buildPrepPack } from "./build";
import { packRequest, type CountdownTarget } from "./countdown-view";
import { buildPrepPackForRequest } from "./server";
import type { PrepPackResult } from "./types";

const JOB_ID_MAX = 200;

export type CountdownSubject = { target: CountdownTarget; application: Application | null };

async function readJob(jobId: string) {
  if (!jobId || jobId.length > JOB_ID_MAX) return null;
  return fetchLiveJobByPublicId(createServerSupabaseClient(await cookies()), jobId);
}

/** A tracker row of this person only: filtered by owner here and by row-level security. */
export async function loadApplicationSubject(userId: string, applicationId: string): Promise<CountdownSubject | null> {
  if (!supabaseConfigured() || !uuidSchema.safeParse(applicationId).success) return null;
  const supabase = createServerSupabaseClient(await cookies());
  const { data, error } = await supabase
    .from("applications")
    .select("*")
    .eq("id", applicationId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    logRouteError("countdown/application", error);
    return null;
  }
  if (!data) return null;

  const application = mapApplicationRow(data as Record<string, unknown>);
  // A listing that has left the index still gets a plan, from the role title.
  const job = application.job_id ? await readJob(application.job_id) : null;
  return {
    application,
    target: { title: application.role, company: application.company, description: job?.description ?? "" },
  };
}

export async function loadJobSubject(jobId: string): Promise<CountdownSubject | null> {
  if (!supabaseConfigured()) return null;
  const job = await readJob(jobId);
  if (!job) return null;
  return {
    application: null,
    target: { title: job.title ?? "Role", company: job.company ?? "", description: job.description ?? "" },
  };
}

/** The existing prep pack. Guides are an extra, so a failure there does not lose the plan. */
export async function buildSubjectPack(target: CountdownTarget): Promise<PrepPackResult> {
  const request = packRequest(target);
  try {
    return await buildPrepPackForRequest(request);
  } catch (error) {
    logRouteError("countdown/pack", error);
    return buildPrepPack({ ...request, guides: [] });
  }
}
