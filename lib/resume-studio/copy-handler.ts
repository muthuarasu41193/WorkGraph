import { z } from "zod";

import { logRouteError } from "../security/log";
import { validationErrorFromZod } from "../validation/errors";
import { LIMITS } from "../validation/primitives";
import type { ResumeCopyStore } from "./copies";
import { handleEnsureBase, type HandlerResult, type SeedSources } from "./handlers";
import { ResumeStoreError, type ResumeDocumentStore, type StoredResumeDocument } from "./store";

/** One tailored copy per job, and no more than this many in total. */
export const MAX_COPIES = 50;
/** The same cap as the resume_documents.target_job_text check. */
const TARGET_TEXT_CHARS = 20_000;
const TITLE_CHARS = 120;

const SIGN_IN_REQUIRED = "Sign in to use Resume Studio.";
const UNAVAILABLE = "Resume Studio is not available right now.";
const LOAD_FAILED = "Could not load your resume. Please try again.";
const SAVE_FAILED = "Could not create your tailored resume. Please try again.";
const TOO_MANY = "You have reached the limit of tailored resumes. Delete one you no longer need first.";
const ROUTE = "api/resume-documents/copy";

export type CopyJobResult =
  | { ok: true; jobId: string; title: string; company: string; description: string }
  | { ok: false; status: number; error: string };

const bodySchema = z.object({ jobId: z.string().trim().min(1, "Job id is required.").max(LIMITS.jobId, "Job id is too long.") }).strict();

function failure(status: number, error: string): HandlerResult {
  return { status, body: { ok: false, error } };
}

function ok(document: StoredResumeDocument, created: boolean): HandlerResult {
  return { status: 200, body: { ok: true, document, created } };
}

/**
 * The user's tailored copy for one job. Asking twice returns the same copy, so "Tailor resume" never
 * makes a second one. A new copy starts from the base resume, which is not changed.
 */
export async function handleCreateCopy(input: {
  userId: string | null;
  store: ResumeDocumentStore | null;
  copies: ResumeCopyStore | null;
  loadSeedSources: (userId: string) => Promise<SeedSources>;
  loadJob: (jobId: string) => Promise<CopyJobResult>;
  body: unknown;
}): Promise<HandlerResult> {
  const { userId, store, copies } = input;
  if (!userId) return failure(401, SIGN_IN_REQUIRED);
  if (!store || !copies) return failure(503, UNAVAILABLE);
  const parsed = bodySchema.safeParse(input.body);
  if (!parsed.success) return failure(400, validationErrorFromZod(parsed.error).message);

  try {
    const job = await input.loadJob(parsed.data.jobId);
    if (!job.ok) return failure(job.status, job.error);

    const existing = await copies.findByTarget(userId, job.jobId);
    if (existing) return ok(existing, false);

    if ((await copies.countCopies(userId)) >= MAX_COPIES) return failure(409, TOO_MANY);

    const base = await handleEnsureBase({ userId, store, loadSeedSources: input.loadSeedSources });
    if (base.status !== 200) return base;
    const source = base.body.document as StoredResumeDocument;

    const inserted = await copies.insertCopy(userId, {
      title: `Resume for ${job.company}`.slice(0, TITLE_CHARS),
      content: source.content,
      templateId: source.templateId,
      target: {
        jobId: job.jobId,
        title: job.title,
        company: job.company,
        text: job.description.trim().slice(0, TARGET_TEXT_CHARS) || null,
      },
    });
    if (inserted !== "exists") return ok(inserted, true);

    // Another request made the copy between our read and our insert.
    const winner = await copies.findByTarget(userId, job.jobId);
    return winner ? ok(winner, false) : failure(500, LOAD_FAILED);
  } catch (error) {
    if (error instanceof ResumeStoreError && error.code === "unavailable") return failure(503, UNAVAILABLE);
    logRouteError(ROUTE, error);
    return failure(500, SAVE_FAILED);
  }
}
