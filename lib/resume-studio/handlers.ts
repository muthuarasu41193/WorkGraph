import { z } from "zod";

import type { Profile } from "../types";
import { logRouteError } from "../security/log";
import { validationErrorFromZod } from "../validation/errors";
import { RESUME_LIMITS, RESUME_TEMPLATES, resumeDocumentSchema } from "./schema";
import { seedResumeDocument } from "./seed";
import { ResumeStoreError, type ResumeDocumentStore } from "./store";

export type HandlerResult = { status: number; body: Record<string, unknown> };

export type SeedSources = { snapshot: unknown; profile: Profile | null };

const SIGN_IN_REQUIRED = "Sign in to use Resume Studio.";
const UNAVAILABLE = "Resume Studio is not available right now.";
const NOT_FOUND = "We could not find that resume.";
const LOAD_FAILED = "Could not load your resume. Please try again.";
const SAVE_FAILED = "Could not save your resume. Please try again.";
const TOO_LARGE = "This resume is too large to save. Shorten some sections and try again.";
const STALE = "This resume changed in another tab. Reload to continue.";
const BASE_TITLE = "Base resume";
const ROUTE = "api/resume-documents";

const uuid = z.string().uuid();

const putSchema = z
  .object({
    expectedVersion: z.number().int().min(1),
    title: z.string().trim().min(1).max(RESUME_LIMITS.title).optional(),
    templateId: z.enum(RESUME_TEMPLATES).optional(),
    content: resumeDocumentSchema.optional(),
  })
  .strict()
  .refine((value) => value.title !== undefined || value.templateId !== undefined || value.content !== undefined, {
    message: "Send a title, a template or the resume content to save.",
  });

function failure(status: number, error: string, extra: Record<string, unknown> = {}): HandlerResult {
  return { status, body: { ok: false, error, ...extra } };
}

function ok(extra: Record<string, unknown>): HandlerResult {
  return { status: 200, body: { ok: true, ...extra } };
}

/** The table not being there yet reads as "unavailable". Nothing from the error reaches the response or the log. */
function storeFailure(error: unknown, fallback: string): HandlerResult {
  if (error instanceof ResumeStoreError && error.code === "unavailable") return failure(503, UNAVAILABLE);
  logRouteError(ROUTE, error);
  return failure(500, fallback);
}

function precondition(userId: string | null, store: ResumeDocumentStore | null): HandlerResult | null {
  if (!userId) return failure(401, SIGN_IN_REQUIRED);
  if (!store) return failure(503, UNAVAILABLE);
  return null;
}

export async function handleListDocuments(input: {
  userId: string | null;
  store: ResumeDocumentStore | null;
}): Promise<HandlerResult> {
  const blocked = precondition(input.userId, input.store);
  if (blocked || !input.userId || !input.store) return blocked ?? failure(503, UNAVAILABLE);
  try {
    return ok({ documents: await input.store.list(input.userId) });
  } catch (error) {
    return storeFailure(error, LOAD_FAILED);
  }
}

/** Creates the base resume from profile and parsed data once. A second call returns the same document. */
export async function handleEnsureBase(input: {
  userId: string | null;
  store: ResumeDocumentStore | null;
  loadSeedSources: (userId: string) => Promise<SeedSources>;
  newId?: () => string;
}): Promise<HandlerResult> {
  const blocked = precondition(input.userId, input.store);
  if (blocked || !input.userId || !input.store) return blocked ?? failure(503, UNAVAILABLE);
  const { userId, store } = input;
  try {
    const existing = await store.findBase(userId);
    if (existing) return ok({ document: existing });

    const sources = await input.loadSeedSources(userId);
    const content = seedResumeDocument({ ...sources, newId: input.newId ?? (() => crypto.randomUUID()) });
    const inserted = await store.insertBase(userId, { title: BASE_TITLE, content });
    if (inserted !== "exists") return ok({ document: inserted });

    // Another request created it between our read and our insert.
    const winner = await store.findBase(userId);
    return winner ? ok({ document: winner }) : failure(500, LOAD_FAILED);
  } catch (error) {
    return storeFailure(error, LOAD_FAILED);
  }
}

export async function handleGetDocument(input: {
  userId: string | null;
  store: ResumeDocumentStore | null;
  id: string;
}): Promise<HandlerResult> {
  const blocked = precondition(input.userId, input.store);
  if (blocked || !input.userId || !input.store) return blocked ?? failure(503, UNAVAILABLE);
  if (!uuid.safeParse(input.id).success) return failure(404, NOT_FOUND);
  try {
    const document = await input.store.get(input.userId, input.id);
    return document ? ok({ document }) : failure(404, NOT_FOUND);
  } catch (error) {
    return storeFailure(error, LOAD_FAILED);
  }
}

export async function handlePutDocument(input: {
  userId: string | null;
  store: ResumeDocumentStore | null;
  id: string;
  body: unknown;
}): Promise<HandlerResult> {
  const blocked = precondition(input.userId, input.store);
  if (blocked || !input.userId || !input.store) return blocked ?? failure(503, UNAVAILABLE);
  if (!uuid.safeParse(input.id).success) return failure(404, NOT_FOUND);

  const parsed = putSchema.safeParse(input.body);
  if (!parsed.success) return failure(400, validationErrorFromZod(parsed.error).message);
  const { content, ...rest } = parsed.data;
  if (content && Buffer.byteLength(JSON.stringify(content), "utf8") > RESUME_LIMITS.contentBytes) {
    return failure(400, TOO_LARGE);
  }

  try {
    const result = await input.store.save(input.userId, input.id, { ...rest, ...(content ? { content } : {}) });
    if (result.kind === "saved") return ok({ document: result.document });
    if (result.kind === "stale") return failure(409, STALE, { currentVersion: result.currentVersion });
    return failure(404, NOT_FOUND);
  } catch (error) {
    return storeFailure(error, SAVE_FAILED);
  }
}
