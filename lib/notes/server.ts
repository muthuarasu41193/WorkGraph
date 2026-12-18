import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session-server";
import { createServerSupabaseClient } from "@/lib/supabase";
import { supabaseConfigured } from "@/lib/supabase-enabled";
import { isValidationError, publicErrorResponse } from "@/lib/validation";
import { createNotesStore, type NotesResult } from "./store";

export type NotesStore = ReturnType<typeof createNotesStore>;

/** `owner` keys the browser fallback to one account. */
function toResponse<T>(result: NotesResult<T>, status: number, owner: string) {
  if (result.kind === "unavailable") return NextResponse.json({ ok: false, error: "unavailable", owner }, { status: 503 });
  if (result.kind === "missing") return NextResponse.json({ ok: false, error: "That note no longer exists." }, { status: 404 });
  return NextResponse.json({ ok: true, data: result.value }, { status });
}

/** Signs the caller in, runs one store call and maps failures to a public message. */
export async function withNotes<T>(run: (store: NotesStore) => Promise<NotesResult<T>>, status = 200) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ ok: false, error: "Sign in to use notes." }, { status: 401 });
    if (!supabaseConfigured()) return toResponse({ kind: "unavailable" }, status, user.id);
    const client = createServerSupabaseClient(await cookies());
    return toResponse(await run(createNotesStore(client, user.id)), status, user.id);
  } catch (error) {
    if (isValidationError(error)) return publicErrorResponse(error, { fallback: "Invalid note.", style: "ok" });
    return publicErrorResponse(error, { fallback: "Could not save your note. Please try again.", style: "ok" });
  }
}
