import { z } from "zod";

/** Pasted text is capped at 20,000 characters, the same cap as resume_documents.target_job_text. */
export const MAX_JOB_TEXT_CHARS = 20_000;
export const MIN_JOB_TEXT_CHARS = 80;
/** 20,000 characters can be up to about 80 KB of UTF-8; leave room for the other fields. */
export const MATCH_BODY_LIMIT_BYTES = 96 * 1024;

/** Strict: a client-sent userId or score is refused, not ignored. Exactly one of jobId or jobText. */
export const matchRequestSchema = z
  .object({
    documentId: z.string().uuid(),
    jobId: z.string().trim().min(1).max(200).optional(),
    jobText: z.string().trim().min(MIN_JOB_TEXT_CHARS).max(MAX_JOB_TEXT_CHARS).optional(),
  })
  .strict()
  .refine((value) => (value.jobId === undefined) !== (value.jobText === undefined), {
    message: "Send either a job id or the job text, not both.",
  });

export type MatchRequest = z.infer<typeof matchRequestSchema>;
