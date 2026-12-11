import { z } from "zod";

import { logRouteError } from "../security/log";
import { validationErrorFromZod } from "../validation/errors";
import { LIMITS } from "../validation/primitives";
import { parseSavedJobIds } from "../validation/saved-jobs";
import { SavedJobsStoreError, type SavedJobsStore } from "./store";

export type HandlerResult = { status: number; body: Record<string, unknown> };

/** The browser list is capped at 500 on the client; one import takes at most this many. */
export const MAX_IMPORT_JOBS = 200;

const SIGN_IN_REQUIRED = "Sign in to save jobs.";
const UNAVAILABLE = "Saved jobs are not available right now.";
const NOT_FOUND = "We could not find that job.";
const LOAD_FAILED = "Could not load your saved jobs. Please try again.";
const SAVE_FAILED = "Could not save this job. Please try again.";
const ROUTE = "api/saved-jobs";

const jobIdField = z.string().trim().min(1, "Job id is required.").max(LIMITS.jobId, "Job id is too long.");
const jobBody = z.object({ jobId: jobIdField }).strict();
// Entries are checked one by one by parseSavedJobIds, so a single bad id does not refuse the whole list.
const importBody = z.object({ jobIds: z.array(z.unknown()).max(MAX_IMPORT_JOBS, "Too many saved jobs.") }).strict();

function failure(status: number, error: string): HandlerResult {
  return { status, body: { ok: false, error } };
}

function ok(extra: Record<string, unknown>): HandlerResult {
  return { status: 200, body: { ok: true, ...extra } };
}

function storeFailure(error: unknown, fallback: string): HandlerResult {
  if (error instanceof SavedJobsStoreError && error.code === "unavailable") return failure(503, UNAVAILABLE);
  logRouteError(ROUTE, error);
  return failure(500, fallback);
}

type Caller = { userId: string | null; store: SavedJobsStore | null };

function precondition(input: Caller): HandlerResult | null {
  if (!input.userId) return failure(401, SIGN_IN_REQUIRED);
  if (!input.store) return failure(503, UNAVAILABLE);
  return null;
}

export type ImportResult = { imported: number; alreadySaved: number; skipped: number };

/**
 * Saves a browser-held list of job ids. Safe to run again: jobs already in the tracker are counted,
 * not duplicated, and jobs that have left the index are counted as skipped.
 */
export async function importSavedJobs(store: SavedJobsStore, userId: string, rawIds: unknown): Promise<ImportResult> {
  const ids = [...new Set(parseSavedJobIds(rawIds))].slice(0, MAX_IMPORT_JOBS);
  const existing = new Set(await store.listIds(userId));
  const wanted = ids.filter((id) => !existing.has(id));
  const alreadySaved = ids.length - wanted.length;
  if (wanted.length === 0) return { imported: 0, alreadySaved, skipped: 0 };

  const jobs = await store.findJobs(wanted);
  const imported = await store.saveMany(userId, jobs);
  // A job another request saved in between counts as already saved, not skipped.
  return { imported, alreadySaved: alreadySaved + (jobs.length - imported), skipped: wanted.length - jobs.length };
}

export async function handleListSaved(input: Caller): Promise<HandlerResult> {
  const blocked = precondition(input);
  if (blocked || !input.userId || !input.store) return blocked ?? failure(503, UNAVAILABLE);
  try {
    return ok({ jobIds: await input.store.listIds(input.userId) });
  } catch (error) {
    return storeFailure(error, LOAD_FAILED);
  }
}

export async function handleSaveJob(input: Caller & { body: unknown }): Promise<HandlerResult> {
  const blocked = precondition(input);
  if (blocked || !input.userId || !input.store) return blocked ?? failure(503, UNAVAILABLE);
  const parsed = jobBody.safeParse(input.body);
  if (!parsed.success) return failure(400, validationErrorFromZod(parsed.error).message);
  try {
    const [job] = await input.store.findJobs([parsed.data.jobId]);
    if (!job) return failure(404, NOT_FOUND);
    const state = await input.store.save(input.userId, job);
    return ok({ jobId: job.jobId, state });
  } catch (error) {
    return storeFailure(error, SAVE_FAILED);
  }
}

export async function handleUnsaveJob(input: Caller & { body: unknown }): Promise<HandlerResult> {
  const blocked = precondition(input);
  if (blocked || !input.userId || !input.store) return blocked ?? failure(503, UNAVAILABLE);
  const parsed = jobBody.safeParse(input.body);
  if (!parsed.success) return failure(400, validationErrorFromZod(parsed.error).message);
  try {
    // False means there was nothing in the saved stage to remove, for example the job is already applied for.
    return ok({ jobId: parsed.data.jobId, removed: await input.store.unsave(input.userId, parsed.data.jobId) });
  } catch (error) {
    return storeFailure(error, SAVE_FAILED);
  }
}

export async function handleImportSaved(input: Caller & { body: unknown }): Promise<HandlerResult> {
  const blocked = precondition(input);
  if (blocked || !input.userId || !input.store) return blocked ?? failure(503, UNAVAILABLE);
  const parsed = importBody.safeParse(input.body);
  if (!parsed.success) return failure(400, validationErrorFromZod(parsed.error).message);
  // An entry that is not a plain string means the body is not what this route accepts.
  if (!parsed.data.jobIds.every((id) => typeof id === "string")) return failure(400, "Send job ids as text.");
  try {
    return ok({ ...(await importSavedJobs(input.store, input.userId, parsed.data.jobIds)) });
  } catch (error) {
    return storeFailure(error, SAVE_FAILED);
  }
}
