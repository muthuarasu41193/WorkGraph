import { z } from "zod";

/** Caps shared by the schema, the API body limit and the database check. */
export const RESUME_LIMITS = {
  sections: 20,
  itemsPerSection: 50,
  bulletsPerItem: 20,
  tagsPerItem: 40,
  tagChars: 80,
  date: 120,
  bulletText: 600,
  heading: 300,
  title: 120,
  contentBytes: 262144,
} as const;

export const RESUME_TEMPLATES = ["plain", "compact"] as const;
export type TemplateId = (typeof RESUME_TEMPLATES)[number];

const SECTION_TYPES = [
  "summary",
  "experience",
  "education",
  "skills",
  "projects",
  "certifications",
  "custom",
] as const;
export type SectionType = (typeof SECTION_TYPES)[number];

const SAFE_LINK_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);

export function isSafeLink(value: string): boolean {
  try {
    return SAFE_LINK_PROTOCOLS.has(new URL(value).protocol);
  } catch {
    return false;
  }
}

const id = z.string().min(1).max(64);

const linkSchema = z
  .object({
    label: z.string().max(60),
    url: z.string().max(500).refine(isSafeLink, "Links must start with http, https or mailto."),
  })
  .strict();

const headerSchema = z
  .object({
    name: z.string().max(200),
    headline: z.string().max(RESUME_LIMITS.heading),
    email: z.string().max(254),
    phone: z.string().max(40),
    location: z.string().max(200),
    links: z.array(linkSchema).max(10),
  })
  .strict();

const bulletSchema = z.object({ id, text: z.string().max(RESUME_LIMITS.bulletText) }).strict();

const itemSchema = z
  .object({
    id,
    heading: z.string().max(RESUME_LIMITS.heading),
    subheading: z.string().max(RESUME_LIMITS.heading),
    start: z.string().max(RESUME_LIMITS.date),
    end: z.string().max(RESUME_LIMITS.date),
    current: z.boolean(),
    bullets: z.array(bulletSchema).max(RESUME_LIMITS.bulletsPerItem),
    tags: z.array(z.string().max(RESUME_LIMITS.tagChars)).max(RESUME_LIMITS.tagsPerItem),
  })
  .strict();

const sectionSchema = z
  .object({
    id,
    type: z.enum(SECTION_TYPES),
    title: z.string().min(1).max(RESUME_LIMITS.title),
    hidden: z.boolean(),
    items: z.array(itemSchema).max(RESUME_LIMITS.itemsPerSection),
  })
  .strict();

export const resumeDocumentSchema = z
  .object({
    schemaVersion: z.literal(1),
    header: headerSchema,
    sections: z.array(sectionSchema).max(RESUME_LIMITS.sections),
  })
  .strict();

export type ResumeDocument = z.infer<typeof resumeDocumentSchema>;
export type ResumeSection = ResumeDocument["sections"][number];
export type ResumeItem = ResumeSection["items"][number];
export type ResumeBullet = ResumeItem["bullets"][number];

export function emptyResumeDocument(): ResumeDocument {
  return {
    schemaVersion: 1,
    header: { name: "", headline: "", email: "", phone: "", location: "", links: [] },
    sections: [],
  };
}
