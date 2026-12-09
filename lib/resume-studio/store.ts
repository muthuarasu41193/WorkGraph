import type { SupabaseClient } from "@supabase/supabase-js";

import { logRouteError } from "../security/log";
import { RESUME_TEMPLATES, resumeDocumentSchema, type ResumeDocument, type TemplateId } from "./schema";

export type ResumeDocumentSummary = {
  id: string;
  title: string;
  isBase: boolean;
  templateId: TemplateId;
  version: number;
  updatedAt: string;
  targetJobTitle: string | null;
  targetCompany: string | null;
  /** Public id of the job a tailored copy was made for. Null for the base resume. */
  targetJobId?: string | null;
};

export type StoredResumeDocument = ResumeDocumentSummary & { content: ResumeDocument };

export type SaveInput = {
  expectedVersion: number;
  title?: string;
  templateId?: TemplateId;
  content?: ResumeDocument;
};

export type SaveResult =
  | { kind: "saved"; document: StoredResumeDocument }
  | { kind: "stale"; currentVersion: number }
  | { kind: "missing" };

/** Every method takes the user id from the session and filters on it. */
export type ResumeDocumentStore = {
  list(userId: string): Promise<ResumeDocumentSummary[]>;
  get(userId: string, id: string): Promise<StoredResumeDocument | null>;
  findBase(userId: string): Promise<StoredResumeDocument | null>;
  insertBase(userId: string, input: { title: string; content: ResumeDocument }): Promise<StoredResumeDocument | "exists">;
  save(userId: string, id: string, input: SaveInput): Promise<SaveResult>;
};

/** `unavailable` means the table is not there yet. The message never carries database text. */
export class ResumeStoreError extends Error {
  readonly code: "unavailable" | "failed";

  constructor(code: "unavailable" | "failed") {
    super(code === "unavailable" ? "resume_store_unavailable" : "resume_store_failed");
    this.name = "ResumeStoreError";
    this.code = code;
  }
}

type DbRow = {
  id: string;
  title: string;
  is_base: boolean;
  template_id: string;
  version: number;
  updated_at: string;
  target_job_title: string | null;
  target_company: string | null;
  target_job_id?: string | null;
  content?: unknown;
};

type DbError = { code?: string; message?: string };

export const TABLE = "resume_documents";
const SUMMARY_COLUMNS =
  "id,title,is_base,template_id,version,updated_at,target_job_title,target_company,target_job_id";
export const FULL_COLUMNS = `${SUMMARY_COLUMNS},content`;
const LIST_LIMIT = 100;

function isMissingRelation(error: DbError): boolean {
  return error.code === "42P01" || error.code === "PGRST205";
}

export function fail(error: DbError): never {
  throw new ResumeStoreError(isMissingRelation(error) ? "unavailable" : "failed");
}

function toSummary(row: DbRow): ResumeDocumentSummary {
  const templateId = (RESUME_TEMPLATES as readonly string[]).includes(row.template_id)
    ? (row.template_id as TemplateId)
    : "plain";
  return {
    id: row.id,
    title: row.title,
    isBase: row.is_base,
    templateId,
    version: row.version,
    updatedAt: row.updated_at,
    targetJobTitle: row.target_job_title,
    targetCompany: row.target_company,
    targetJobId: row.target_job_id ?? null,
  };
}

export function toStored(row: DbRow): StoredResumeDocument {
  const content = resumeDocumentSchema.safeParse(row.content);
  if (!content.success) throw new ResumeStoreError("failed");
  return { ...toSummary(row), content: content.data };
}

export function createSupabaseResumeDocumentStore(client: SupabaseClient): ResumeDocumentStore {
  return {
    async list(userId) {
      const { data, error } = await client
        .from(TABLE)
        .select(SUMMARY_COLUMNS)
        .eq("user_id", userId)
        .order("updated_at", { ascending: false })
        .limit(LIST_LIMIT);
      if (error) fail(error);
      return ((data ?? []) as unknown as DbRow[]).map(toSummary);
    },

    async get(userId, id) {
      const { data, error } = await client
        .from(TABLE)
        .select(FULL_COLUMNS)
        .eq("user_id", userId)
        .eq("id", id)
        .maybeSingle();
      if (error) fail(error);
      return data ? toStored(data as unknown as DbRow) : null;
    },

    async findBase(userId) {
      const { data, error } = await client
        .from(TABLE)
        .select(FULL_COLUMNS)
        .eq("user_id", userId)
        .eq("is_base", true)
        .maybeSingle();
      if (error) fail(error);
      return data ? toStored(data as unknown as DbRow) : null;
    },

    async insertBase(userId, input) {
      const { data, error } = await client
        .from(TABLE)
        .insert({ user_id: userId, title: input.title, is_base: true, template_id: "plain", content: input.content })
        .select(FULL_COLUMNS)
        .single();
      if (error) {
        if (error.code === "23505") return "exists";
        fail(error);
      }
      return toStored(data as unknown as DbRow);
    },

    async save(userId, id, input) {
      const patch: Record<string, unknown> = {
        version: input.expectedVersion + 1,
        updated_at: new Date().toISOString(),
      };
      if (input.title !== undefined) patch.title = input.title;
      if (input.templateId !== undefined) patch.template_id = input.templateId;
      if (input.content !== undefined) patch.content = input.content;

      const { data, error } = await client
        .from(TABLE)
        .update(patch)
        .eq("user_id", userId)
        .eq("id", id)
        .eq("version", input.expectedVersion)
        .select(FULL_COLUMNS);
      if (error) fail(error);
      const rows = (data ?? []) as unknown as DbRow[];
      if (rows.length > 0) return { kind: "saved", document: toStored(rows[0]) };

      // Nothing matched: either the version moved on or the row is not the caller's.
      const current = await client.from(TABLE).select("version").eq("user_id", userId).eq("id", id).maybeSingle();
      if (current.error) fail(current.error);
      const version = (current.data as { version?: number } | null)?.version;
      return typeof version === "number" ? { kind: "stale", currentVersion: version } : { kind: "missing" };
    },
  };
}

/** The user's newest parsed resume, or undefined when there is none or the read fails. */
export async function readLatestParsedSnapshot(client: SupabaseClient, userId: string): Promise<unknown> {
  const { data, error } = await client
    .from("resume_versions")
    .select("parsed_snapshot")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    logRouteError("resume-studio/snapshot", error);
    return undefined;
  }
  return (data as { parsed_snapshot?: unknown } | null)?.parsed_snapshot;
}
