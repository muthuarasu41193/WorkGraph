import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

import { getSessionUser } from "../../../lib/auth/session-server";
import { supabaseServiceRoleConfigured } from "../../../lib/supabase-enabled";
import {
  isValidationError,
  parseJsonBody,
  profileContributorInputSchema,
  profileContributorIntakeSchema,
  publicErrorResponse,
} from "../../../lib/validation";
import { workgraphApiEnabled } from "../../../lib/workgraph-api";
import { workgraphBffFetch } from "../../../lib/workgraph-bff";

function getRequiredEnv(key: string): string {
  const value = process.env[key];
  if (!value) throw new Error(`Missing required environment variable: ${key}`);
  return value;
}

type ManualProfilePayload = {
  email?: string;
  full_name?: string;
  headline?: string;
  industry?: string;
  summary?: string;
  location?: string;
  linkedin_url?: string;
  github_url?: string;
  website_url?: string;
  skills?: string[];
  experience?: string[];
  education?: string[];
  years_of_experience?: number;
  contribution_types?: string[];
  contributor_acknowledged?: boolean;
};

function calculateCompleteness(payload: ManualProfilePayload): number {
  let score = 0;
  if (payload.full_name?.trim()) score += 15;
  if (payload.email?.trim()) score += 15;
  if (payload.headline?.trim()) score += 10;
  if ((payload.skills ?? []).length > 0) score += 15;
  if ((payload.experience ?? []).length > 0) score += 15;
  if ((payload.education ?? []).length > 0) score += 5;
  if (payload.linkedin_url?.trim() && payload.github_url?.trim()) score += 15;
  if (payload.industry?.trim()) score += 5;
  if (payload.years_of_experience !== undefined) score += 5;
  if ((payload.contribution_types ?? []).length > 0) score += 5;
  return Math.min(100, score);
}

export async function POST(request: Request) {
  try {
    const sessionUser = await getSessionUser(request);
    if (!sessionUser) {
      return NextResponse.json({ error: "Not authenticated. Please sign in and try again." }, { status: 401 });
    }

    const body = await parseJsonBody(request, profileContributorInputSchema);
    const email = body.email?.trim() || sessionUser.email || "";
    if (!email) {
      return NextResponse.json({ error: "Email is required." }, { status: 400 });
    }

    const payload: ManualProfilePayload = {
      email,
      full_name: body.full_name?.trim() || "",
      headline: body.headline?.trim() || "",
      industry: body.industry?.trim() || "",
      summary: body.summary?.trim() || "",
      location: body.location?.trim() || "",
      linkedin_url: body.linkedin_url?.trim() || "",
      github_url: body.github_url?.trim() || "",
      website_url: body.website_url?.trim() || "",
      skills: body.skills ?? [],
      experience: body.experience ?? [],
      education: body.education ?? [],
      years_of_experience: body.years_of_experience,
      contribution_types: body.contribution_types,
      contributor_acknowledged: body.contributor_acknowledged,
    };

    const profile_completeness = calculateCompleteness(payload);
    const work_experience = (payload.experience ?? []).map((line) => ({
      title: line,
      company: "",
      duration: "",
      description: "",
    }));
    const education = (payload.education ?? []).map((line) => ({
      degree: line,
      institution: "",
      year: "",
    }));

    if (!supabaseServiceRoleConfigured()) {
      if (!workgraphApiEnabled()) {
        return NextResponse.json(
          { error: "Configure NEXT_PUBLIC_SUPABASE_* and SUPABASE_SERVICE_ROLE_KEY, or WORKGRAPH_API_URL." },
          { status: 503 },
        );
      }
      const wgBody = {
        email,
        full_name: payload.full_name || "",
        headline: payload.headline || "",
        industry: payload.industry || "",
        summary: payload.summary || "",
        location: payload.location || "",
        linkedin_url: payload.linkedin_url || "",
        github_url: payload.github_url || "",
        website_url: payload.website_url || "",
        skills: payload.skills,
        work_experience,
        education,
        years_of_experience: payload.years_of_experience,
        contribution_types: payload.contribution_types,
        contributor_acknowledged: payload.contributor_acknowledged,
        resume_raw_text: [
          payload.full_name ? `Name: ${payload.full_name}` : "",
          payload.headline ? `Headline: ${payload.headline}` : "",
          payload.skills?.length ? `Skills: ${payload.skills.join(", ")}` : "",
          payload.experience?.length ? `Experience: ${payload.experience.join(" | ")}` : "",
          payload.education?.length ? `Education: ${payload.education.join(" | ")}` : "",
        ]
          .filter(Boolean)
          .join("\n"),
        profile_completeness,
      };
      const data = await workgraphBffFetch<{ profile: Record<string, unknown> }>("/profile/me", {
        method: "PUT",
        request,
        body: JSON.stringify(wgBody),
      });
      return NextResponse.json({
        success: true,
        profile: data.profile,
        profile_completeness,
      });
    }

    const supabase = createClient(
      getRequiredEnv("NEXT_PUBLIC_SUPABASE_URL"),
      getRequiredEnv("SUPABASE_SERVICE_ROLE_KEY")
    );

    const { data, error } = await supabase
      .from("profiles")
      .upsert(
        {
          id: sessionUser.id,
          email: payload.email,
          full_name: payload.full_name || null,
          headline: payload.headline || null,
          industry: payload.industry || null,
          summary: payload.summary || null,
          location: payload.location || null,
          linkedin_url: payload.linkedin_url || null,
          github_url: payload.github_url || null,
          website_url: payload.website_url || null,
          skills: payload.skills,
          work_experience,
          education,
          years_of_experience: payload.years_of_experience,
          contribution_types: payload.contribution_types,
          contributor_acknowledged: payload.contributor_acknowledged,
          contributor_acknowledged_at: payload.contributor_acknowledged
            ? new Date().toISOString()
            : null,
          resume_raw_text: [
            payload.full_name ? `Name: ${payload.full_name}` : "",
            payload.headline ? `Headline: ${payload.headline}` : "",
            payload.skills?.length ? `Skills: ${payload.skills.join(", ")}` : "",
            payload.experience?.length ? `Experience: ${payload.experience.join(" | ")}` : "",
            payload.education?.length ? `Education: ${payload.education.join(" | ")}` : "",
          ]
            .filter(Boolean)
            .join("\n"),
          profile_completeness,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" }
      )
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: "Could not save your profile. Please try again." }, { status: 500 });
    }

    return NextResponse.json({ success: true, profile: data, profile_completeness });
  } catch (error) {
    if (isValidationError(error)) {
      return publicErrorResponse(error, { fallback: "Invalid profile data." });
    }
    return publicErrorResponse(error, { fallback: "Could not save your profile. Please try again." });
  }
}

export async function PATCH(request: Request) {
  try {
    const sessionUser = await getSessionUser(request);
    if (!sessionUser) {
      return NextResponse.json({ error: "Not authenticated. Please sign in and try again." }, { status: 401 });
    }

    const body = await parseJsonBody(request, profileContributorIntakeSchema);
    const updates: Record<string, unknown> = {
      linkedin_url: body.linkedin_url,
      github_url: body.github_url,
      contribution_types: body.contribution_types,
      contributor_acknowledged: true,
      contributor_acknowledged_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    for (const field of ["full_name", "headline", "location", "summary", "industry"] as const) {
      const value = body[field]?.trim();
      if (value) updates[field] = value;
    }
    if (body.years_of_experience !== undefined && body.years_of_experience !== null) {
      updates.years_of_experience = body.years_of_experience;
    }

    if (!supabaseServiceRoleConfigured()) {
      if (!workgraphApiEnabled()) {
        return NextResponse.json(
          { error: "Configure NEXT_PUBLIC_SUPABASE_* and SUPABASE_SERVICE_ROLE_KEY, or WORKGRAPH_API_URL." },
          { status: 503 },
        );
      }
      const data = await workgraphBffFetch<{ profile: Record<string, unknown> }>("/profile/me", {
        method: "PATCH",
        request,
        body: JSON.stringify(updates),
      });
      return NextResponse.json({ success: true, profile: data.profile });
    }

    const supabase = createClient(
      getRequiredEnv("NEXT_PUBLIC_SUPABASE_URL"),
      getRequiredEnv("SUPABASE_SERVICE_ROLE_KEY"),
    );
    const { data, error } = await supabase
      .from("profiles")
      .update(updates)
      .eq("id", sessionUser.id)
      .select()
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: "Could not save contributor details. Please try again." }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json(
        { error: "Your profile was not found. Try manual entry or upload your resume again." },
        { status: 404 },
      );
    }

    return NextResponse.json({ success: true, profile: data });
  } catch (error) {
    if (isValidationError(error)) {
      return publicErrorResponse(error, { fallback: "Invalid contributor details." });
    }
    return publicErrorResponse(error, { fallback: "Could not save contributor details. Please try again." });
  }
}
