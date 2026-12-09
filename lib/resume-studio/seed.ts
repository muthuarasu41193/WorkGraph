import { normalizedResumeSchema, type NormalizedResume } from "../resume-intelligence/schema";
import type { Profile } from "../types";
import {
  RESUME_LIMITS,
  emptyResumeDocument,
  isSafeLink,
  type ResumeDocument,
  type ResumeItem,
  type ResumeSection,
  type SectionType,
} from "./schema";

const INLINE_GLYPHS = /[•▪●◦‣]/g;
const LEADING_MARKER = /^\s*[-*–—]\s+/;
const SENTENCE_BREAK = /(?<=[.!?])\s+(?=[\p{Lu}\d"“(])/u;
const MAX_ITEMS = RESUME_LIMITS.itemsPerSection;

/** Packs words into pieces of at most `max` characters. A single longer word is cut. */
function packWords(text: string, max: number): string[] {
  const pieces: string[] = [];
  let current = "";
  for (const word of text.split(" ")) {
    if (word.length > max) {
      if (current) pieces.push(current);
      current = "";
      for (let at = 0; at < word.length; at += max) pieces.push(word.slice(at, at + max));
      continue;
    }
    const next = current ? `${current} ${word}` : word;
    if (next.length > max) {
      pieces.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) pieces.push(current);
  return pieces;
}

/** Splits text longer than the bullet cap at sentence boundaries, then at spaces. Nothing is dropped. */
function chunkLine(line: string): string[] {
  const max = RESUME_LIMITS.bulletText;
  if (line.length <= max) return [line];
  const chunks: string[] = [];
  let current = "";
  for (const sentence of line.split(SENTENCE_BREAK)) {
    const next = current ? `${current} ${sentence}` : sentence;
    if (next.length <= max) {
      current = next;
      continue;
    }
    if (current) chunks.push(current);
    if (sentence.length <= max) {
      current = sentence;
    } else {
      const pieces = packWords(sentence, max);
      current = pieces.pop() ?? "";
      chunks.push(...pieces);
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/** One bullet per line or bullet marker. Over-long text is cut at sentences, never mid-word. */
export function splitBullets(text: string): string[] {
  return text
    .replace(INLINE_GLYPHS, "\n")
    .split(/\r?\n/)
    .map((line) => line.replace(LEADING_MARKER, "").replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .flatMap(chunkLine);
}

function clip(value: string | null | undefined, max: number): string {
  return (value ?? "").trim().slice(0, max);
}

function withScheme(raw: string): string {
  const value = raw.trim();
  return /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
}

type SeedJob = {
  title: string;
  company: string;
  start: string;
  end: string;
  current: boolean;
  description: string;
};

type SeedSource = {
  name: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  links: Array<{ label: string; raw: string }>;
  summary: string;
  jobs: SeedJob[];
  education: Array<{ degree: string; institution: string; start: string; end: string }>;
  skills: string[];
  projects: Array<{ name: string; description: string }>;
  certifications: string[];
};

function emptySource(): SeedSource {
  return {
    name: "",
    headline: "",
    email: "",
    phone: "",
    location: "",
    links: [],
    summary: "",
    jobs: [],
    education: [],
    skills: [],
    projects: [],
    certifications: [],
  };
}

/** Legacy profile JSON is loosely shaped: a row can be missing a field or hold null. */
const text = (value: unknown): string => (typeof value === "string" ? value : "");

function profileJob(job: unknown): SeedSource["jobs"][number] {
  const row = (job ?? {}) as Record<string, unknown>;
  return {
    title: text(row.title),
    company: text(row.company),
    start: text(row.duration),
    end: "",
    current: false,
    description: text(row.description),
  };
}

function profileSchool(entry: unknown): SeedSource["education"][number] {
  const row = (entry ?? {}) as Record<string, unknown>;
  return { degree: text(row.degree), institution: text(row.institution), start: "", end: text(row.year) };
}

function fromProfile(profile: Profile | null): SeedSource {
  if (!profile) return emptySource();
  return {
    name: profile.full_name ?? "",
    headline: profile.headline ?? "",
    email: profile.email ?? "",
    phone: profile.phone ?? "",
    location: profile.location ?? "",
    links: [
      { label: "LinkedIn", raw: profile.linkedin_url ?? "" },
      { label: "GitHub", raw: profile.github_url ?? "" },
      { label: "Website", raw: profile.website_url ?? "" },
    ],
    summary: profile.summary ?? "",
    jobs: profile.work_experience.map(profileJob).filter((job) => job.title || job.company || job.description),
    education: profile.education.map(profileSchool).filter((row) => row.degree || row.institution),
    skills: profile.skills,
    projects: [],
    certifications: profile.certifications,
  };
}

function fromParsed(resume: NormalizedResume, profile: Profile | null): SeedSource {
  const fallback = fromProfile(profile);
  const id = resume.identity;
  const link = (label: string, parsed: string | undefined, index: number) => ({
    label,
    raw: parsed ?? fallback.links[index]?.raw ?? "",
  });
  return {
    name: id.full_name?.value ?? fallback.name,
    headline: id.headline?.value ?? resume.target_roles[0]?.value ?? fallback.headline,
    email: id.email?.value ?? fallback.email,
    phone: id.phone?.value ?? fallback.phone,
    location: id.location?.value ?? fallback.location,
    links: [
      link("LinkedIn", id.linkedin_url?.value, 0),
      link("GitHub", id.github_url?.value, 1),
      link("Website", id.website_url?.value, 2),
    ],
    summary: resume.professional_summary?.value ?? fallback.summary,
    jobs: resume.experience.map((job) => ({
      title: job.title,
      company: job.company,
      start: job.start_date ?? job.duration,
      end: job.end_date ?? "",
      current: job.is_current,
      description: job.description,
    })),
    education: resume.education.map((row) => ({
      degree: row.degree,
      institution: row.institution,
      start: row.start_year ?? "",
      end: row.end_year ?? row.year,
    })),
    skills: resume.skills.map((entry) => entry.skill),
    projects: resume.projects.map((project) => ({ name: project.name, description: project.description })),
    certifications: resume.certifications.map((cert) => cert.name),
  };
}

function uniqueSkills(skills: readonly string[]): string[] {
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const raw of skills) {
    const skill = raw.trim();
    const key = skill.toLowerCase();
    if (!skill || skill.length > 80 || seen.has(key)) continue;
    seen.add(key);
    kept.push(skill);
  }
  return kept;
}

export function seedResumeDocument(input: {
  snapshot: unknown;
  profile: Profile | null;
  newId: () => string;
}): ResumeDocument {
  const parsed = normalizedResumeSchema.safeParse(input.snapshot);
  const source = parsed.success ? fromParsed(parsed.data, input.profile) : fromProfile(input.profile);
  const { newId } = input;

  const item = (fields: Partial<Omit<ResumeItem, "id" | "bullets">>, bulletTexts: string[]): ResumeItem => ({
    id: newId(),
    heading: "",
    subheading: "",
    start: "",
    end: "",
    current: false,
    tags: [],
    ...fields,
    bullets: bulletTexts.slice(0, RESUME_LIMITS.bulletsPerItem).map((text) => ({ id: newId(), text })),
  });

  const section = (type: SectionType, title: string, items: ResumeItem[]): ResumeSection[] =>
    items.length === 0 ? [] : [{ id: newId(), type, title, hidden: false, items: items.slice(0, MAX_ITEMS) }];

  const heading = RESUME_LIMITS.heading;
  const skillItems: ResumeItem[] = [];
  const skills = uniqueSkills(source.skills);
  for (let at = 0; at < skills.length; at += RESUME_LIMITS.tagsPerItem) {
    skillItems.push(item({ tags: skills.slice(at, at + RESUME_LIMITS.tagsPerItem) }, []));
  }

  const links = source.links
    .map(({ label, raw }) => ({ label, url: raw.trim() ? withScheme(raw) : "" }))
    .filter(({ url }) => url.length > 0 && url.length <= 500 && isSafeLink(url));

  const base = emptyResumeDocument();
  return {
    ...base,
    header: {
      name: clip(source.name, 200),
      headline: clip(source.headline, heading),
      email: clip(source.email, 254),
      phone: clip(source.phone, 40),
      location: clip(source.location, 200),
      links: links.slice(0, 10),
    },
    sections: [
      ...section(
        "summary",
        "Summary",
        source.summary.trim() ? [item({}, splitBullets(source.summary))] : [],
      ),
      ...section(
        "experience",
        "Experience",
        source.jobs.map((job) =>
          item(
            {
              heading: clip(job.title, heading),
              subheading: clip(job.company, heading),
              start: clip(job.start, 120),
              end: clip(job.end, 120),
              current: job.current,
            },
            splitBullets(job.description),
          ),
        ),
      ),
      ...section(
        "education",
        "Education",
        source.education.map((row) =>
          item(
            {
              heading: clip(row.degree, heading),
              subheading: clip(row.institution, heading),
              start: clip(row.start, 120),
              end: clip(row.end, 120),
            },
            [],
          ),
        ),
      ),
      ...section("skills", "Skills", skillItems),
      ...section(
        "projects",
        "Projects",
        source.projects.map((project) => item({ heading: clip(project.name, heading) }, splitBullets(project.description))),
      ),
      ...section(
        "certifications",
        "Certifications",
        source.certifications
          .filter((name) => name.trim())
          .map((name) => item({ heading: clip(name, heading) }, [])),
      ),
    ],
  };
}
