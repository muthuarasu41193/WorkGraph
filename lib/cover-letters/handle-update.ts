import { NextResponse } from "next/server";

import { logRouteError } from "@/lib/security/log";
import {
  coverLetterIdSchema,
  coverLetterUpdateSchema,
} from "@/lib/validation/cover-letters";
import { isValidationError, parseWithSchema, publicErrorResponse } from "@/lib/validation";

import { requireCoverLetterSession } from "./session";

const FAILED = "Could not save your changes. Please try again.";
const NOT_YET = "Changes to saved letters cannot be stored yet. Download or copy your letter to keep it.";

export async function handleCoverLetterUpdate(
  request: Request,
  id: string,
  requireSession: typeof requireCoverLetterSession = requireCoverLetterSession,
): Promise<NextResponse> {
  try {
    parseWithSchema(coverLetterIdSchema, id);
    const body = parseWithSchema(coverLetterUpdateSchema, await request.json().catch(() => ({})));

    const auth = await requireSession(request);
    if (!auth.ok) return auth.response;

    const { data, error } = await auth.supabase
      .from("cover_letters")
      .update({
        generated_letter: body.letter,
        template_id: body.templateId,
        header: body.header,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("user_id", auth.userId)
      .select("id")
      .maybeSingle();

    if (error) {
      logRouteError("cover-letters/update", error);
      // The columns and the update permission arrive with a hand-run migration.
      if (["PGRST204", "42703", "42501"].includes(error.code)) {
        return NextResponse.json({ error: NOT_YET }, { status: 503 });
      }
      return NextResponse.json({ error: FAILED }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ error: "Cover letter not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (isValidationError(error)) {
      return publicErrorResponse(error, { fallback: "Invalid request." });
    }
    logRouteError("cover-letters/update", error);
    return publicErrorResponse(error, { fallback: FAILED });
  }
}
