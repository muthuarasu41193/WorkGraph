import type { SupabaseClient } from "@supabase/supabase-js";

import type { ResumeDocument, TemplateId } from "./schema";
import { FULL_COLUMNS, TABLE, fail, toStored, type StoredResumeDocument } from "./store";

/** The job a tailored copy was made for. `text` is the posting, capped by the table check at 20,000 characters. */
export type CopyTarget = { jobId: string; title: string; company: string; text: string | null };

/** Every method takes the user id from the session and filters on it. */
export type ResumeCopyStore = {
  findByTarget(userId: string, jobId: string): Promise<StoredResumeDocument | null>;
  countCopies(userId: string): Promise<number>;
  /** "exists" when the user already has a copy for that job (the unique index decides). */
  insertCopy(
    userId: string,
    input: { title: string; content: ResumeDocument; templateId: TemplateId; target: CopyTarget },
  ): Promise<StoredResumeDocument | "exists">;
};

type DbRow = Parameters<typeof toStored>[0];

export function createSupabaseResumeCopyStore(client: SupabaseClient): ResumeCopyStore {
  return {
    async findByTarget(userId, jobId) {
      const { data, error } = await client
        .from(TABLE)
        .select(FULL_COLUMNS)
        .eq("user_id", userId)
        .eq("target_job_id", jobId)
        .maybeSingle();
      if (error) fail(error);
      return data ? toStored(data as unknown as DbRow) : null;
    },

    async countCopies(userId) {
      const { count, error } = await client
        .from(TABLE)
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("is_base", false);
      if (error) fail(error);
      return count ?? 0;
    },

    async insertCopy(userId, input) {
      const { data, error } = await client
        .from(TABLE)
        .insert({
          user_id: userId,
          title: input.title,
          is_base: false,
          template_id: input.templateId,
          content: input.content,
          target_job_id: input.target.jobId,
          target_job_title: input.target.title,
          target_company: input.target.company,
          target_job_text: input.target.text,
        })
        .select(FULL_COLUMNS)
        .single();
      if (error) {
        if (error.code === "23505") return "exists";
        fail(error);
      }
      return toStored(data as unknown as DbRow);
    },
  };
}
