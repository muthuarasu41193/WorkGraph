import type { SupabaseClient } from "@supabase/supabase-js";

import { buildInitialTimeline } from "../applications";
import { logRouteError } from "../security/log";

export type SavedJob = {
  jobId: string;
  company: string;
  role: string;
  jobUrl: string | null;
};

/** Every method takes the user id from the session and filters on it. */
export type SavedJobsStore = {
  /** Job ids the user has in their tracker, saved or further along. */
  listIds(userId: string): Promise<string[]>;
  save(userId: string, job: SavedJob): Promise<"created" | "exists">;
  /** Returns how many rows were created. Rows that already exist are not an error. */
  saveMany(userId: string, jobs: SavedJob[]): Promise<number>;
  /** Removes the row only while it is still in the `saved` stage. */
  unsave(userId: string, jobId: string): Promise<boolean>;
  /** Live catalog jobs by public id, in one or two queries however many ids are given. */
  findJobs(jobIds: string[]): Promise<SavedJob[]>;
};

export class SavedJobsStoreError extends Error {
  constructor(public readonly code: "unavailable" | "failed") {
    super(code);
    this.name = "SavedJobsStoreError";
  }
}

const UNIQUE_VIOLATION = "23505";
const JOB_COLUMNS = "id, external_id, title, company, apply_url";
const IN_CHUNK = 200;

type DbError = { code?: string };

function failure(error: DbError): SavedJobsStoreError {
  // Missing table, column or enum value: the migration has not been applied yet.
  const code = error.code === "42P01" || error.code === "22P02" || error.code === "42703" ? "unavailable" : "failed";
  if (code === "failed") logRouteError("saved-jobs-store", error);
  return new SavedJobsStoreError(code);
}

function insertRow(userId: string, job: SavedJob, today: string) {
  return {
    user_id: userId,
    company: job.company,
    role: job.role,
    status: "saved",
    applied_date: today,
    job_url: job.jobUrl,
    job_id: job.jobId,
    timeline: buildInitialTimeline("saved", today),
  };
}

export function createSupabaseSavedJobsStore(client: SupabaseClient): SavedJobsStore {
  const today = () => new Date().toISOString().slice(0, 10);

  async function save(userId: string, job: SavedJob): Promise<"created" | "exists"> {
    const { error } = await client.from("applications").insert(insertRow(userId, job, today()));
    if (!error) return "created";
    if (error.code === UNIQUE_VIOLATION) return "exists";
    throw failure(error);
  }

  return {
    async listIds(userId) {
      const { data, error } = await client
        .from("applications")
        .select("job_id")
        .eq("user_id", userId)
        .not("job_id", "is", null);
      if (error) throw failure(error);
      return (data ?? []).map((row) => String((row as { job_id: string }).job_id));
    },

    save,

    async saveMany(userId, jobs) {
      if (jobs.length === 0) return 0;
      const date = today();
      const { error } = await client.from("applications").insert(jobs.map((job) => insertRow(userId, job, date)));
      if (!error) return jobs.length;
      if (error.code !== UNIQUE_VIOLATION) throw failure(error);
      // Another request saved one of these between our read and our insert. The batch is all or nothing,
      // so take the rare path one row at a time and let the unique index decide each.
      let created = 0;
      for (const job of jobs) {
        if ((await save(userId, job)) === "created") created += 1;
      }
      return created;
    },

    async unsave(userId, jobId) {
      const { data, error } = await client
        .from("applications")
        .delete()
        .eq("user_id", userId)
        .eq("job_id", jobId)
        .eq("status", "saved")
        .select("id");
      if (error) throw failure(error);
      return (data ?? []).length > 0;
    },

    async findJobs(jobIds) {
      const found = new Map<string, SavedJob>();
      const toJob = (row: Record<string, unknown>, jobId: string): SavedJob => ({
        jobId,
        company: String(row.company ?? "").trim() || "Company",
        role: String(row.title ?? "").trim() || "Role",
        jobUrl: typeof row.apply_url === "string" && row.apply_url.trim() ? row.apply_url.trim().slice(0, 500) : null,
      });

      for (let at = 0; at < jobIds.length; at += IN_CHUNK) {
        const chunk = jobIds.slice(at, at + IN_CHUNK);
        const external = await client
          .from("jobs")
          .select(JOB_COLUMNS)
          .eq("is_community", false)
          .in("external_id", chunk);
        if (external.error) throw failure(external.error);
        for (const row of (external.data ?? []) as Record<string, unknown>[]) {
          const id = String(row.external_id ?? "");
          if (id && chunk.includes(id)) found.set(id, toJob(row, id));
        }

        // /jobs/[id] also accepts the numeric row id when a listing has no external id.
        const numeric = chunk.filter((id) => !found.has(id) && /^\d+$/.test(id)).map(Number);
        if (numeric.length > 0) {
          const byId = await client.from("jobs").select(JOB_COLUMNS).eq("is_community", false).in("id", numeric);
          if (byId.error) throw failure(byId.error);
          for (const row of (byId.data ?? []) as Record<string, unknown>[]) {
            const id = String(row.id);
            found.set(id, toJob(row, id));
          }
        }
      }
      return [...found.values()];
    },
  };
}
