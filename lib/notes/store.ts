import type { SupabaseClient } from "@supabase/supabase-js";
import { isMissingRelationError } from "../db/missing-relation";
import { NOTES_PER_USER_MAX, type Note, type NoteCreate, type NoteUpdate } from "./schema";

const TABLE = "workspace_notes";
const COLUMNS = "id,kind,title,body,done,due_on,updated_at";

export type NotesResult<T> = { kind: "ok"; value: T } | { kind: "unavailable" } | { kind: "missing" };

function failed(error: unknown): { kind: "unavailable" } {
  if (isMissingRelationError(error)) return { kind: "unavailable" };
  throw new Error("notes_query_failed", { cause: error });
}

/** Every query filters on the session user id as well as relying on row security. */
export function createNotesStore(client: SupabaseClient, userId: string) {
  return {
    async list(): Promise<NotesResult<Note[]>> {
      const { data, error } = await client
        .from(TABLE)
        .select(COLUMNS)
        .eq("user_id", userId)
        .order("updated_at", { ascending: false })
        .limit(NOTES_PER_USER_MAX);
      return error ? failed(error) : { kind: "ok", value: (data ?? []) as Note[] };
    },

    async create(input: NoteCreate): Promise<NotesResult<Note>> {
      const { data, error } = await client
        .from(TABLE)
        .insert({ ...input, user_id: userId })
        .select(COLUMNS)
        .single();
      return error ? failed(error) : { kind: "ok", value: data as Note };
    },

    async update(id: string, patch: NoteUpdate): Promise<NotesResult<Note>> {
      const { data, error } = await client
        .from(TABLE)
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("user_id", userId)
        .eq("id", id)
        .select(COLUMNS)
        .maybeSingle();
      if (error) return failed(error);
      return data ? { kind: "ok", value: data as Note } : { kind: "missing" };
    },

    async remove(id: string): Promise<NotesResult<null>> {
      const { error } = await client.from(TABLE).delete().eq("user_id", userId).eq("id", id);
      return error ? failed(error) : { kind: "ok", value: null };
    },
  };
}
