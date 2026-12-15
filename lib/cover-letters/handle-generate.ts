import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";

import { recordEvent } from "@/lib/metrics/record";
import { extractResumeTextFromBuffer } from "@/lib/resume-intelligence/extract-text";
import { extractFromResumeText } from "@/lib/resume-intelligence/heuristic";
import { logErrorCode, logRouteError } from "@/lib/security/log";
import { canUse, type Entitlement } from "@/lib/subscription/entitlements";
import { runWithAiContext } from "@/lib/ai/context";
import { recordUsage } from "@/lib/subscription/usage";
import {
  coverLetterGenerateSchema,
  isValidationError,
  parseWithSchema,
  publicErrorResponse,
} from "@/lib/validation";
import { parseResumeUploadFile } from "@/lib/validation/resume";

import { requireCoverLetterSession, type CoverLetterSession } from "./session";
import { generateCoverLetter, type GenerateCoverLetterParams, type GeneratedCoverLetter } from "./service";

export type ResumeLoadResult =
  | { ok: true; resumeText: string }
  | { ok: false; status: number; error: string };

export type CoverLetterGenerateDependencies = {
  requireSession: (request: Request) => Promise<CoverLetterSession>;
  loadResumeText: (session: Extract<CoverLetterSession, { ok: true }>) => Promise<ResumeLoadResult>;
  generate: (params: GenerateCoverLetterParams) => Promise<GeneratedCoverLetter>;
  canUseFeature?: (userId: string, feature: "cover_letter") => Promise<Entitlement>;
  record?: (userId: string, feature: "cover_letter") => Promise<void>;
  extractResume?: (file: File) => Promise<string>;
};

/**
 * Text of a resume uploaded for one letter. The file is read and thrown away:
 * nothing is stored and the profile is not touched.
 */
async function extractUploadedResume(file: File): Promise<string> {
  const buffer = Buffer.from(await file.arrayBuffer());
  return (await extractResumeTextFromBuffer(buffer, file.name, file.type)).text;
}

function senderFrom(resumeText: string) {
  const found = extractFromResumeText(resumeText);
  return {
    name: found.full_name,
    email: found.email ?? "",
    phone: found.phone ?? "",
    location: found.location ?? "",
    link: found.linkedin_url ?? "",
  };
}

/** A multipart request carries an optional resume file beside the job fields. */
async function readRequest(request: Request): Promise<{ fields: unknown; upload: unknown }> {
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data")) {
    return { fields: await request.json().catch(() => ({})), upload: undefined };
  }
  const form = await request.formData().catch(() => null);
  if (!form) return { fields: {}, upload: null };
  return {
    fields: {
      jobTitle: form.get("jobTitle") ?? "",
      company: form.get("company") ?? "",
      jobDescription: form.get("jobDescription") ?? "",
    },
    upload: form.get("resume"),
  };
}

/**
 * The resume is the session user's saved one, or a file sent with this request.
 * A user id in the request body is never used, nor resume text in a JSON body.
 */
export async function loadCoverLetterResumeText(session: {
  supabase: SupabaseClient;
  userId: string;
}): Promise<ResumeLoadResult> {
  const { data: profile, error: profileError } = await session.supabase
    .from("profiles")
    .select("id, resume_raw_text")
    .eq("id", session.userId)
    .single();

  if (profileError || !profile) {
    return { ok: false, status: 404, error: "Profile not found." };
  }

  const resumeText =
    typeof profile.resume_raw_text === "string" ? profile.resume_raw_text.trim() : "";
  if (!resumeText) {
    return {
      ok: false,
      status: 400,
      error: "No resume found. Please upload your resume first.",
    };
  }

  return { ok: true, resumeText };
}

function limitResponse(decision: Entitlement) {
  if (decision.reason === "limit_reached") {
    return NextResponse.json(
      {
        error: "limit_reached",
        used: decision.used,
        limit: decision.limit,
        resetsAt: decision.resetsAt,
        upgradeUrl: "/pricing",
      },
      { status: 402 },
    );
  }
  return NextResponse.json(
    { error: "Could not generate a cover letter. Please try again." },
    { status: 503 },
  );
}

export async function handleCoverLetterGenerate(
  request: Request,
  deps: Partial<CoverLetterGenerateDependencies> = {},
): Promise<NextResponse> {
  const requireSession = deps.requireSession ?? requireCoverLetterSession;
  const loadResumeText = deps.loadResumeText ?? loadCoverLetterResumeText;
  const generate = deps.generate ?? generateCoverLetter;
  const canUseFeature = deps.canUseFeature ?? ((userId: string) => canUse(userId, "cover_letter"));
  const record = deps.record ?? ((userId: string) => recordUsage(userId, "cover_letter"));
  const extractResume = deps.extractResume ?? extractUploadedResume;

  try {
    const { fields, upload } = await readRequest(request);
    const body = parseWithSchema(coverLetterGenerateSchema, fields);

    const auth = await requireSession(request);
    if (!auth.ok) return auth.response;

    let resumeText: string;
    let contact: ReturnType<typeof senderFrom> | undefined;

    if (upload === undefined) {
      const resume = await loadResumeText(auth);
      if (!resume.ok) {
        return NextResponse.json({ error: resume.error }, { status: resume.status });
      }
      const decision = await canUseFeature(auth.userId, "cover_letter");
      if (!decision.allowed) return limitResponse(decision);
      resumeText = resume.resumeText;
    } else {
      const file = parseResumeUploadFile(upload);
      // Reading a file costs work, so the monthly limit is checked first.
      const decision = await canUseFeature(auth.userId, "cover_letter");
      if (!decision.allowed) return limitResponse(decision);
      resumeText = await extractResume(file);
      contact = senderFrom(resumeText);
    }

    try {
      const generated = await runWithAiContext({ userId: auth.userId, feature: "cover_letter" }, () =>
        generate({
          jobTitle: body.jobTitle,
          company: body.company,
          jobDescription: body.jobDescription,
          resumeText,
        }),
      );
      if (typeof generated.letter !== "string" || !generated.letter.trim()) {
        return NextResponse.json(
          { error: "Could not generate a cover letter. Please try again." },
          { status: 500 },
        );
      }
      const warnings = Array.isArray(generated.warnings)
        ? generated.warnings.filter((item) => typeof item === "string" && item.trim().length > 0)
        : [];
      try {
        await record(auth.userId, "cover_letter");
      } catch (error) {
        logErrorCode("cover-letters/generate", "usage_record_failed");
        logRouteError("cover-letters/generate", error);
      }
      await recordEvent("cover_letter", auth.userId, {
        warning_count: warnings.length,
      });
      return NextResponse.json({ letter: generated.letter, warnings, ...(contact ? { contact } : {}) });
    } catch (err) {
      logRouteError("cover-letters/generate", err);
      return NextResponse.json(
        { error: "Could not generate a cover letter. Please try again." },
        { status: 500 },
      );
    }
  } catch (error) {
    if (isValidationError(error)) {
      return publicErrorResponse(error, { fallback: "Invalid request." });
    }
    logRouteError("cover-letters/generate", error);
    return publicErrorResponse(error, {
      fallback: "Could not generate a cover letter. Please try again.",
    });
  }
}
