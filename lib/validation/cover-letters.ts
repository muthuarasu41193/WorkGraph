import { z } from "zod";

import {
  HEADER_LIMITS,
  INKS,
  TEMPLATES,
  type InkId,
  type TemplateId,
} from "@/lib/cover-letters/document";

import { LIMITS, uuidSchema } from "./primitives";

export const coverLetterIdSchema = uuidSchema;

export const coverLetterGenerateSchema = z.object({
  jobTitle: z.string().trim().min(1, "Job title is required.").max(LIMITS.jobTitle, "Job title is too long."),
  company: z.string().trim().min(1, "Company is required.").max(LIMITS.company, "Company is too long."),
  jobDescription: z
    .string()
    .trim()
    .min(1, "Job description is required.")
    .max(LIMITS.jobDescription, "Job description is too long."),
});

export type CoverLetterGenerateInput = z.infer<typeof coverLetterGenerateSchema>;

const headerField = (max: number) => z.string().max(max, "That detail is too long.");

export const coverLetterTemplateSchema = z.enum(
  TEMPLATES.map((template) => template.id) as [TemplateId, ...TemplateId[]],
);

export const coverLetterHeaderSchema = z.object({
  name: headerField(HEADER_LIMITS.name),
  email: headerField(HEADER_LIMITS.email),
  phone: headerField(HEADER_LIMITS.phone),
  location: headerField(HEADER_LIMITS.location),
  link: headerField(HEADER_LIMITS.link),
  date: headerField(HEADER_LIMITS.date),
  recipient: headerField(HEADER_LIMITS.recipient),
  ink: z.enum(INKS.map((ink) => ink.id) as [InkId, ...InkId[]]),
});

export const coverLetterUpdateSchema = z.object({
  letter: z
    .string()
    .trim()
    .min(1, "Cover letter is required.")
    .max(LIMITS.coverLetter, "Cover letter is too long."),
  templateId: coverLetterTemplateSchema,
  header: coverLetterHeaderSchema,
});

export const coverLetterSaveSchema = z.object({
  templateId: coverLetterTemplateSchema.optional(),
  header: coverLetterHeaderSchema.optional(),
  jobTitle: z.string().trim().min(1, "Job title is required.").max(LIMITS.jobTitle, "Job title is too long."),
  company: z.string().trim().min(1, "Company is required.").max(LIMITS.company, "Company is too long."),
  jobDescription: z
    .string()
    .trim()
    .max(LIMITS.jobDescription, "Job description is too long.")
    .optional()
    .transform((value) => (value ? value : undefined)),
  letter: z
    .string()
    .trim()
    .min(1, "Cover letter is required.")
    .max(LIMITS.coverLetter, "Cover letter is too long."),
});

export type CoverLetterSaveInput = z.infer<typeof coverLetterSaveSchema>;
