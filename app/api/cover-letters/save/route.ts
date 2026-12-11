import { NextResponse } from "next/server";

import { requireCoverLetterSession } from "@/lib/cover-letters/session";
import { logRouteError } from "@/lib/security/log";
import {
  coverLetterSaveSchema,
  isValidationError,
  parseWithSchema,
  publicErrorResponse,
} from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const rawBody = await request.json().catch(() => ({}));
    const body = parseWithSchema(coverLetterSaveSchema, rawBody);

    const auth = await requireCoverLetterSession(request);
    if (!auth.ok) return auth.response;

    const base = {
      user_id: auth.userId,
      job_title: body.jobTitle,
      company: body.company,
      job_description: body.jobDescription ?? null,
      generated_letter: body.letter,
    };
    const insert = (values: Record<string, unknown>) =>
      auth.supabase.from("cover_letters").insert(values).select("id, created_at").single();

    let { data, error } = await insert({
      ...base,
      ...(body.templateId ? { template_id: body.templateId } : {}),
      ...(body.header ? { header: body.header } : {}),
    });
    // The template and header columns arrive with a hand-run migration. Until then, still save the letter.
    let detailsSaved = true;
    if (error?.code === "PGRST204" || error?.code === "42703") {
      detailsSaved = false;
      ({ data, error } = await insert(base));
    }

    if (error || !data) {
      logRouteError("cover-letters/save", error);
      return NextResponse.json(
        { error: "Could not save your cover letter. Please try again." },
        { status: 500 },
      );
    }

    return NextResponse.json({
      id: data.id as string,
      created_at: data.created_at as string,
      detailsSaved,
    });
  } catch (error) {
    if (isValidationError(error)) {
      return publicErrorResponse(error, { fallback: "Invalid request." });
    }
    logRouteError("cover-letters/save", error);
    return publicErrorResponse(error, {
      fallback: "Could not save your cover letter. Please try again.",
    });
  }
}
