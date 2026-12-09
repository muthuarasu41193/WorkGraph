/**
 * Database access for the match engine. Runs with the service role, so every query on a
 * user table filters on the session user id itself. Nothing here accepts a user id from a request body.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { resumeDocumentSchema, type ResumeDocument } from "../resume-studio/schema";
import { extractResponseSchema } from "./schemas";
import { SCORER_VERSION, type ExtractedItem, type MatchBreakdown } from "./types";

export type StoredReport = { breakdown: MatchBreakdown };

export type NewReport = {
  resumeDocumentId: string;
  /** Catalog job id, or null for a pasted posting. */
  jobId: string | null;
  requirementHash: string;
  resumeHash: string;
  breakdown: MatchBreakdown;
};

export type LoadedResume = { doc: ResumeDocument; targetJobText: string | null };

export type MatchStore = {
  getRequirementSet(hash: string, promptVersion: string): Promise<ExtractedItem[] | null>;
  putRequirementSet(hash: string, items: ExtractedItem[], model: string, promptVersion: string): Promise<void>;
  getReport(userId: string, resumeHash: string, requirementHash: string): Promise<StoredReport | null>;
  putReport(userId: string, input: NewReport): Promise<"saved" | "exists">;
  loadResume(userId: string, documentId: string): Promise<LoadedResume | null>;
};

/** The message never carries database text, which can include row values. */
export class MatchStoreError extends Error {
  constructor() {
    super("match_store_failed");
    this.name = "MatchStoreError";
  }
}

type DbError = { code?: string; message?: string };

function fail(): never {
  throw new MatchStoreError();
}

function looksLikeBreakdown(value: unknown): value is MatchBreakdown {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<MatchBreakdown>;
  return typeof candidate.score === "number" && Array.isArray(candidate.items);
}

export function createSupabaseMatchStore(client: SupabaseClient): MatchStore {
  return {
    async getRequirementSet(hash, promptVersion) {
      const { data, error } = await client
        .from("job_requirement_sets")
        .select("items,prompt_version")
        .eq("content_hash", hash)
        .maybeSingle();
      if (error) fail();
      const row = data as { items?: unknown; prompt_version?: string } | null;
      if (!row || row.prompt_version !== promptVersion) return null;
      const items = extractResponseSchema.shape.items.safeParse(row.items);
      return items.success && items.data.length > 0 ? items.data : null;
    },

    async putRequirementSet(hash, items, model, promptVersion) {
      const { error } = await client
        .from("job_requirement_sets")
        .upsert({ content_hash: hash, items, model, prompt_version: promptVersion }, { onConflict: "content_hash" });
      if (error) fail();
    },

    async getReport(userId, resumeHash, requirementHash) {
      const { data, error } = await client
        .from("match_reports")
        .select("breakdown")
        .eq("user_id", userId)
        .eq("resume_hash", resumeHash)
        .eq("requirement_hash", requirementHash)
        .eq("scorer_version", SCORER_VERSION)
        .maybeSingle();
      if (error) fail();
      const breakdown = (data as { breakdown?: unknown } | null)?.breakdown;
      return looksLikeBreakdown(breakdown) ? { breakdown } : null;
    },

    async putReport(userId, input) {
      const { error } = await client.from("match_reports").insert({
        user_id: userId,
        resume_document_id: input.resumeDocumentId,
        job_id: input.jobId,
        requirement_hash: input.requirementHash,
        resume_hash: input.resumeHash,
        score: input.breakdown.score,
        breakdown: input.breakdown,
        scorer_version: SCORER_VERSION,
      });
      if (error) {
        if ((error as DbError).code === "23505") return "exists";
        fail();
      }
      return "saved";
    },

    async loadResume(userId, documentId) {
      const { data, error } = await client
        .from("resume_documents")
        .select("content,target_job_text")
        .eq("user_id", userId)
        .eq("id", documentId)
        .maybeSingle();
      if (error) fail();
      if (!data) return null;
      const row = data as { content?: unknown; target_job_text?: string | null };
      const doc = resumeDocumentSchema.safeParse(row.content);
      return doc.success ? { doc: doc.data, targetJobText: row.target_job_text ?? null } : null;
    },
  };
}
