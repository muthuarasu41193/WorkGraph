import { z } from "zod";

import { educationLinesSchema, educationListSchema } from "./education";
import { experienceLinesSchema, workExperienceListSchema } from "./experience";
import {
  LIMITS,
  optionalEmail,
  optionalLink,
  optionalTrimmed,
  trimmedField,
} from "./primitives";
import { certificationsSchema, skillsInputSchema } from "./skills";

export const CONTRIBUTION_TYPES = [
  "interview_experience",
  "preparation_guide",
  "candidate_advice",
] as const;

const contributionTypesSchema = z
  .array(z.enum(CONTRIBUTION_TYPES))
  .min(1, "Choose at least one contribution type.")
  .max(CONTRIBUTION_TYPES.length, "Choose no more than three contribution types.");

function publicProfileUrl(domain: "linkedin.com" | "github.com", label: string) {
  return z
    .string()
    .trim()
    .min(1, `${label} profile is required.`)
    .max(LIMITS.url, "Link is too long.")
    .url(`Enter a valid ${label} profile URL.`)
    .refine((value) => {
      try {
        const url = new URL(value);
        return (
          url.protocol === "https:" &&
          (url.hostname.toLowerCase() === domain || url.hostname.toLowerCase() === `www.${domain}`)
        );
      } catch {
        return false;
      }
    }, `Enter a public ${label} profile URL using https://${domain}.`);
}

const acknowledgedContributorGuidelines = z
  .boolean()
  .refine((acknowledged) => acknowledged, "Please confirm the contributor guidelines.");

const optionalYears = z
  .number()
  .int()
  .min(0)
  .max(LIMITS.years, "Years of experience is too large.")
  .nullable()
  .optional();

/**
 * Manual profile fields accepted by the profile routes.
 * Experience and education may be simple lines (current UI) or structured objects.
 */
export const profileManualInputSchema = z.object({
  email: optionalEmail,
  full_name: optionalTrimmed(LIMITS.name),
  headline: optionalTrimmed(LIMITS.headline),
  summary: optionalTrimmed(LIMITS.summary),
  location: optionalTrimmed(LIMITS.location),
  linkedin_url: optionalLink,
  github_url: optionalLink,
  website_url: optionalLink,
  skills: skillsInputSchema.optional(),
  experience: experienceLinesSchema.optional(),
  education: educationLinesSchema.optional(),
  industry: optionalTrimmed(LIMITS.industry),
  years_of_experience: optionalYears,
  contribution_types: z.array(z.enum(CONTRIBUTION_TYPES)).max(CONTRIBUTION_TYPES.length).optional(),
  contributor_acknowledged: z.boolean().optional(),
});

export type ProfileManualInput = z.infer<typeof profileManualInputSchema>;

/** New contributor profile submitted from the manual profile setup path. */
export const profileContributorInputSchema = profileManualInputSchema.extend({
  full_name: trimmedField(LIMITS.name, { min: 1 }),
  headline: trimmedField(LIMITS.headline, { min: 1 }),
  industry: trimmedField(LIMITS.industry, { min: 1 }),
  years_of_experience: z.number().int().min(0).max(LIMITS.years),
  linkedin_url: publicProfileUrl("linkedin.com", "LinkedIn"),
  github_url: publicProfileUrl("github.com", "GitHub"),
  skills: skillsInputSchema.refine((skills) => skills.length > 0, "Add at least one area of expertise."),
  experience: experienceLinesSchema.min(1, "Add at least one role, internship, or relevant project."),
  contribution_types: contributionTypesSchema,
  contributor_acknowledged: acknowledgedContributorGuidelines,
});

/** Required safety fields and optional resume-derived profile corrections. */
export const profileContributorIntakeSchema = z.object({
  full_name: optionalTrimmed(LIMITS.name),
  headline: optionalTrimmed(LIMITS.headline),
  location: optionalTrimmed(LIMITS.location),
  summary: optionalTrimmed(LIMITS.summary),
  industry: optionalTrimmed(LIMITS.industry),
  years_of_experience: optionalYears,
  linkedin_url: publicProfileUrl("linkedin.com", "LinkedIn"),
  github_url: publicProfileUrl("github.com", "GitHub"),
  contribution_types: contributionTypesSchema,
  contributor_acknowledged: acknowledgedContributorGuidelines,
});

/** Structured profile upsert (v2 / FastAPI / parsed resume fields). */
export const profileUpsertSchema = z.object({
  email: optionalEmail,
  full_name: optionalTrimmed(LIMITS.name),
  headline: optionalTrimmed(LIMITS.headline),
  summary: optionalTrimmed(LIMITS.summary),
  location: optionalTrimmed(LIMITS.location),
  phone: optionalTrimmed(LIMITS.phone),
  linkedin_url: optionalLink,
  github_url: optionalLink,
  website_url: optionalLink,
  skills: skillsInputSchema.optional(),
  work_experience: workExperienceListSchema.optional(),
  education: educationListSchema.optional(),
  certifications: certificationsSchema.optional(),
  resume_raw_text: z.string().max(LIMITS.resumeText, "Resume text is too long.").nullable().optional(),
  profile_completeness: z.number().int().min(0).max(100).nullable().optional(),
  ats_score: z.number().int().min(0).max(100).nullable().optional(),
  ats_feedback: z.record(z.unknown()).nullable().optional(),
  years_of_experience: optionalYears,
  industry: optionalTrimmed(LIMITS.industry),
  contribution_types: z.array(z.enum(CONTRIBUTION_TYPES)).max(CONTRIBUTION_TYPES.length).optional(),
  contributor_acknowledged: z.boolean().optional(),
});

export type ProfileUpsertInput = z.infer<typeof profileUpsertSchema>;

export const profileHeroPatchSchema = z.object({
  full_name: optionalTrimmed(LIMITS.name),
  headline: optionalTrimmed(LIMITS.headline),
  location: optionalTrimmed(LIMITS.location),
  summary: optionalTrimmed(LIMITS.summary),
});
