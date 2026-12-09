import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { loadUserProfile } from "../load-profile";
import { createServerSupabaseClient } from "../supabase";
import { supabaseConfigured } from "../supabase-enabled";
import { RESUME_LIMITS } from "./schema";
import type { HandlerResult, SeedSources } from "./handlers";
import { loadTailoringJob } from "../tailoring/handle";
import { createSupabaseResumeCopyStore, type ResumeCopyStore } from "./copies";
import type { CopyJobResult } from "./copy-handler";
import { createSupabaseResumeDocumentStore, readLatestParsedSnapshot, type ResumeDocumentStore } from "./store";

/** A save body is the resume content plus a little for the other fields. */
export const RESUME_BODY_LIMIT_BYTES = RESUME_LIMITS.contentBytes + 4096;

export type ResumeStudioServer = {
  store: ResumeDocumentStore | null;
  copies: ResumeCopyStore | null;
  loadJob: (jobId: string) => Promise<CopyJobResult>;
  loadSeedSources: (userId: string) => Promise<SeedSources>;
};

/**
 * The user's own cookie client, so row level security applies on top of the
 * user_id filter every store query already has. Null store when Supabase is not configured.
 */
export async function resumeStudioServer(): Promise<ResumeStudioServer> {
  if (!supabaseConfigured()) {
    return {
      store: null,
      copies: null,
      loadJob: async () => ({ ok: false, status: 503, error: "Resume Studio is not available right now." }),
      loadSeedSources: async () => ({ snapshot: undefined, profile: null }),
    };
  }
  const client = createServerSupabaseClient(await cookies());
  return {
    store: createSupabaseResumeDocumentStore(client),
    copies: createSupabaseResumeCopyStore(client),
    loadJob: (jobId) => loadTailoringJob({ supabase: client }, jobId),
    loadSeedSources: async (userId) => {
      const [snapshot, profile] = await Promise.all([
        readLatestParsedSnapshot(client, userId),
        loadUserProfile(userId).catch(() => null),
      ]);
      return { snapshot, profile };
    },
  };
}

export function respond(result: HandlerResult) {
  return NextResponse.json(result.body, { status: result.status, headers: { "Cache-Control": "no-store" } });
}
