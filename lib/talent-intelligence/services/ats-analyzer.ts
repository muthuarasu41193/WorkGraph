/** ATSAnalyzer — deterministic baseline checks before LLM refinement. */
import { formatResumeDate } from "../../resume-studio/format-date";
import type { ResumeDocument, ResumeItem, ResumeSection, SectionType } from "../../resume-studio/schema";
import type { ATSIndicator } from "../types";

/** Word bounds shared by the text check below and the document check. */
export const LENGTH_MIN_WORDS = 200;
export const LENGTH_MAX_WORDS = 1200;

export function runDeterministicAtsChecks(resumeText: string): ATSIndicator[] {
  const indicators: ATSIndicator[] = [];
  const lines = resumeText.split(/\n/).filter(Boolean);
  const wordCount = resumeText.split(/\s+/).length;

  indicators.push({
    category: "Length",
    status: wordCount < LENGTH_MIN_WORDS ? "critical" : wordCount > LENGTH_MAX_WORDS ? "warning" : "good",
    observation: `Resume is approximately ${wordCount} words.`,
    recommendation:
      wordCount < LENGTH_MIN_WORDS
        ? "Add more detail about your genuine experience."
        : wordCount > LENGTH_MAX_WORDS
          ? "Consider tightening — recruiters scan quickly."
          : "Length is within a typical range.",
  });

  const hasEmail = /[\w.+-]+@[\w.-]+\.\w+/.test(resumeText);
  indicators.push({
    category: "Contact Information",
    status: hasEmail ? "good" : "critical",
    observation: hasEmail ? "Email address detected." : "No email address found.",
    recommendation: hasEmail ? "Ensure contact info is at the top." : "Add a professional email address.",
  });

  const bulletCount = lines.filter((l) => /^[\-*•]/.test(l.trim())).length;
  indicators.push({
    category: "Bullet Quality",
    status: bulletCount >= 5 ? "good" : bulletCount >= 2 ? "warning" : "critical",
    observation: `Found ${bulletCount} bullet-style lines.`,
    recommendation: "Use bullets with action verbs and measurable outcomes where you have them.",
  });

  const actionVerbs = /\b(led|built|designed|implemented|improved|reduced|increased|managed|developed|created)\b/gi;
  const verbMatches = resumeText.match(actionVerbs)?.length ?? 0;
  indicators.push({
    category: "Action Verbs",
    status: verbMatches >= 5 ? "good" : verbMatches >= 2 ? "warning" : "critical",
    observation: `Detected ${verbMatches} common action verbs.`,
    recommendation: "Start bullets with strong verbs describing what you actually did.",
  });

  return indicators;
}

// ---------------------------------------------------------------------------
// File readability check (spec 5.4): deterministic points per section.
// ---------------------------------------------------------------------------

/** Bump on any change to a threshold or a point value below. */
export const FILE_CHECK_VERSION = 1;

export type FileCheckId =
  | "contact"
  | "experience"
  | "bullets"
  | "skills"
  | "summary"
  | "education"
  | "dates"
  | "length";

export type FileCheckSection = {
  id: FileCheckId;
  label: string;
  points: number;
  max: number;
  status: ATSIndicator["status"];
  observation: string;
  recommendation: string;
};

export type FileCheckResult = {
  version: number;
  score: number;
  sections: FileCheckSection[];
};

const EMAIL_FIELD = /^[\w.+-]+@[\w.-]+\.\w+$/;
const PHONE_DIGITS = { min: 7, max: 15 } as const;
const SUMMARY_WORDS = { full: 90, half: 150 } as const;
const SKILLS_FULL = 3;

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

/** Sections a reader of the printed page would see. Hidden sections are not rendered. */
function visibleSections(doc: ResumeDocument, type: SectionType): ResumeSection[] {
  return doc.sections.filter((section) => section.type === type && !section.hidden);
}

function visibleItems(doc: ResumeDocument, type: SectionType): ResumeItem[] {
  return visibleSections(doc, type).flatMap((section) => section.items);
}

function itemWords(item: ResumeItem): number {
  return (
    countWords(item.heading) +
    countWords(item.subheading) +
    item.bullets.reduce((sum, bullet) => sum + countWords(bullet.text), 0)
  );
}

function section(
  id: FileCheckId,
  label: string,
  max: number,
  earned: number,
  observation: string,
  recommendation: string,
): FileCheckSection {
  const points = Math.max(0, Math.min(max, Math.round(earned)));
  const status: ATSIndicator["status"] = points === max ? "good" : points === 0 ? "critical" : "warning";
  return { id, label, points, max, status, observation, recommendation };
}

function checkContact(doc: ResumeDocument): FileCheckSection {
  const { header } = doc;
  const digits = header.phone.replace(/\D/g, "").length;
  const parts: ReadonlyArray<readonly [string, number, boolean]> = [
    ["name", 4, header.name.trim() !== ""],
    ["email", 4, EMAIL_FIELD.test(header.email.trim())],
    ["phone", 4, digits >= PHONE_DIGITS.min && digits <= PHONE_DIGITS.max],
    ["location", 3, header.location.trim() !== ""],
  ];
  const missing = parts.filter(([, , present]) => !present).map(([name]) => name);
  const earned = parts.reduce((sum, [, value, present]) => sum + (present ? value : 0), 0);
  return section(
    "contact",
    "Contact details",
    15,
    earned,
    missing.length === 0
      ? "Name, email, phone and location are all present."
      : `Missing or unreadable: ${missing.join(", ")}.`,
    missing.length === 0 ? "Keep your contact details at the top." : "Fill in the missing contact details.",
  );
}

function checkSummary(doc: ResumeDocument): FileCheckSection {
  const total = visibleItems(doc, "summary").reduce((sum, item) => sum + itemWords(item), 0);
  if (total === 0) {
    return section("summary", "Summary", 10, 0, "No summary found.", "Add a two or three sentence summary.");
  }
  if (total <= SUMMARY_WORDS.full) {
    return section("summary", "Summary", 10, 10, `The summary is ${total} words.`, "Keep it short.");
  }
  const earned = total <= SUMMARY_WORDS.half ? 5 : 0;
  return section(
    "summary",
    "Summary",
    10,
    earned,
    `The summary is ${total} words, which reads as one long block.`,
    `Shorten it to ${SUMMARY_WORDS.full} words or fewer.`,
  );
}

function checkEducation(doc: ResumeDocument): FileCheckSection {
  const found = visibleItems(doc, "education").some((item) => item.heading.trim() !== "");
  return section(
    "education",
    "Education",
    10,
    found ? 10 : 0,
    found ? "An education entry was found." : "No education entry found.",
    found ? "Keep degree and school easy to find." : "Add your degree or training, with the school.",
  );
}

function checkSkills(doc: ResumeDocument): FileCheckSection {
  const distinct = new Set(
    visibleItems(doc, "skills")
      .flatMap((item) => item.tags)
      .map((tag) => tag.trim().toLowerCase())
      .filter(Boolean),
  );
  const earned = distinct.size >= SKILLS_FULL ? 10 : distinct.size > 0 ? 5 : 0;
  return section(
    "skills",
    "Skills",
    10,
    earned,
    distinct.size === 0 ? "No skills listed." : `${distinct.size} distinct skills listed.`,
    distinct.size >= SKILLS_FULL ? "Keep skills specific." : `List at least ${SKILLS_FULL} skills you really have.`,
  );
}

function isCompleteJob(item: ResumeItem): boolean {
  const hasEnd = item.current || item.end.trim() !== "";
  return item.heading.trim() !== "" && item.subheading.trim() !== "" && item.start.trim() !== "" && hasEnd;
}

function checkExperience(doc: ResumeDocument): FileCheckSection {
  const items = visibleItems(doc, "experience");
  if (items.length === 0) {
    return section("experience", "Experience", 25, 0, "No experience entries found.", "Add your work history, newest first.");
  }
  const complete = items.filter(isCompleteJob).length;
  return section(
    "experience",
    "Experience",
    25,
    (25 * complete) / items.length,
    `${complete} of ${items.length} roles have a title, company and dates.`,
    complete === items.length ? "Keep every role in the same shape." : "Give every role a title, a company and dates.",
  );
}

type DateStyle = "month-year" | "year" | "other";

const MONTH_YEAR = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4}$/;

/** `2021-01` and `Jan 2021` are both month-year, because the page prints them the same way. */
function dateStyle(value: string): DateStyle {
  const printed = formatResumeDate(value);
  if (MONTH_YEAR.test(printed)) return "month-year";
  return /^\d{4}$/.test(printed) ? "year" : "other";
}

function datesToCheck(doc: ResumeDocument): string[] {
  return [...visibleItems(doc, "experience"), ...visibleItems(doc, "education")].flatMap((item) => {
    const end = item.current || /^present$/i.test(item.end.trim()) ? "" : item.end;
    return [item.start, end].map((value) => value.trim()).filter(Boolean);
  });
}

function checkDates(doc: ResumeDocument): FileCheckSection {
  const styles = new Set(datesToCheck(doc).map(dateStyle));
  if (styles.size === 0) {
    return section("dates", "Dates", 5, 0, "No dates found.", "Add start and end dates to your roles.");
  }
  const consistent = styles.size === 1 && !styles.has("other");
  return section(
    "dates",
    "Dates",
    5,
    consistent ? 5 : 0,
    consistent ? "Dates use one format." : "Dates mix formats or use words a reader cannot place.",
    consistent ? "Keep one date format." : "Use one format throughout, such as Jan 2021.",
  );
}

export const ACTION_VERBS: ReadonlySet<string> = new Set([
  "led", "built", "designed", "implemented", "improved", "reduced", "increased", "managed", "developed",
  "created", "launched", "delivered", "drove", "owned", "ran", "grew", "cut", "saved", "negotiated",
  "analysed", "analyzed", "automated", "streamlined", "coordinated", "trained", "mentored", "planned",
  "produced", "wrote", "shipped", "migrated", "optimised", "optimized", "resolved", "established",
  "introduced", "oversaw", "directed", "supervised", "secured", "won", "generated", "closed", "sold",
  "audited", "reconciled", "forecast", "budgeted", "redesigned", "rebuilt", "expanded", "simplified",
  "standardised", "standardized", "completed", "prepared", "processed", "reviewed", "tested", "maintained",
]);

/** Openers that describe a duty, not an action. Some end in "ed", so they are checked first. */
export const WEAK_OPENERS: ReadonlySet<string> = new Set([
  "responsible", "worked", "helped", "assisted", "tasked", "involved", "participated", "duties",
]);

const LEADING_GLYPHS = /^[\s\-*•–—·]+/;
const RESULT_MARK = /[\d%$₹€£]/;
const BULLET_WORDS = { min: 6, max: 35 } as const;
const BULLET_TARGETS = { action: 0.8, result: 0.3, length: 0.8 } as const;

function firstWord(text: string): string {
  const word = text.replace(LEADING_GLYPHS, "").split(/\s+/)[0] ?? "";
  return /^[a-z]+/.exec(word.toLowerCase())?.[0] ?? "";
}

function isActionFirst(text: string): boolean {
  const word = firstWord(text);
  if (!word || WEAK_OPENERS.has(word)) return false;
  return ACTION_VERBS.has(word) || /^[a-z]{3,}ed$/.test(word);
}

function isSensibleLength(text: string): boolean {
  const count = countWords(text);
  return count >= BULLET_WORDS.min && count <= BULLET_WORDS.max;
}

function scaled(max: number, rate: number, target: number): number {
  return max * Math.min(1, rate / target);
}

const percent = (rate: number): string => `${Math.round(rate * 100)}%`;

function checkBullets(doc: ResumeDocument): FileCheckSection {
  const texts = [...visibleItems(doc, "experience"), ...visibleItems(doc, "projects")]
    .flatMap((item) => item.bullets.map((bullet) => bullet.text.trim()))
    .filter(Boolean);
  if (texts.length === 0) {
    return section("bullets", "Bullet points", 20, 0, "No bullet points found.", "Add bullets that say what you did and what changed.");
  }
  const rate = (test: (text: string) => boolean) => texts.filter(test).length / texts.length;
  const action = rate(isActionFirst);
  const result = rate((text) => RESULT_MARK.test(text));
  const length = rate(isSensibleLength);
  const earned =
    scaled(8, action, BULLET_TARGETS.action) +
    scaled(6, result, BULLET_TARGETS.result) +
    scaled(6, length, BULLET_TARGETS.length);
  const weakest =
    action < BULLET_TARGETS.action
      ? "Start bullets with an action verb such as led, built or reduced."
      : result < BULLET_TARGETS.result
        ? "Add a number, such as a percentage, amount or count, to more bullets."
        : length < BULLET_TARGETS.length
          ? `Keep bullets between ${BULLET_WORDS.min} and ${BULLET_WORDS.max} words.`
          : "Keep bullets short and specific.";
  return section(
    "bullets",
    "Bullet points",
    20,
    earned,
    `${percent(action)} start with an action verb, ${percent(result)} show a result, ${percent(length)} are a sensible length.`,
    weakest,
  );
}

/** Titles an applicant tracking system recognises, per section type. Custom sections are not checked. */
export const STANDARD_TITLES: Readonly<Record<Exclude<SectionType, "custom">, readonly string[]>> = {
  summary: ["summary", "professional summary", "career summary", "profile", "professional profile", "objective", "career objective"],
  experience: ["experience", "work experience", "professional experience", "employment history", "work history"],
  education: ["education", "education and training", "academic background"],
  skills: ["skills", "technical skills", "key skills", "core skills", "core competencies"],
  projects: ["projects", "selected projects", "personal projects"],
  certifications: ["certifications", "certificates", "licenses and certifications", "licences and certifications"],
};

function normalizeTitle(title: string): string {
  return title.toLowerCase().replace(/&/g, " and ").replace(/\s+/g, " ").trim();
}

function isStandardTitle(section: ResumeSection): boolean {
  if (section.type === "custom") return true;
  return STANDARD_TITLES[section.type].includes(normalizeTitle(section.title));
}

function contentWords(doc: ResumeDocument): number {
  const items = doc.sections.filter((section) => !section.hidden).flatMap((section) => section.items);
  return (
    countWords(doc.header.headline) +
    items.reduce((sum, item) => sum + itemWords(item) + countWords(item.tags.join(" ")), 0)
  );
}

function checkLength(doc: ResumeDocument): FileCheckSection {
  const total = contentWords(doc);
  const lengthOk = total >= LENGTH_MIN_WORDS && total <= LENGTH_MAX_WORDS;
  const shown = doc.sections.filter((section) => !section.hidden);
  const namesOk = shown.length > 0 && shown.every(isStandardTitle);
  const observations = [
    lengthOk ? `About ${total} words.` : `About ${total} words, outside the usual ${LENGTH_MIN_WORDS} to ${LENGTH_MAX_WORDS}.`,
    namesOk ? "Section names are standard." : "Some section names are unusual or missing.",
  ];
  return section(
    "length",
    "Length and section names",
    5,
    (lengthOk ? 3 : 0) + (namesOk ? 2 : 0),
    observations.join(" "),
    lengthOk && namesOk
      ? "Keep standard headings such as Experience and Education."
      : "Aim for one to two pages and use standard section names.",
  );
}

/** Deterministic points per section for a resume document. Same input, same output. */
export function checkResumeFile(doc: ResumeDocument): FileCheckResult {
  const sections = [
    checkContact(doc),
    checkExperience(doc),
    checkBullets(doc),
    checkSkills(doc),
    checkSummary(doc),
    checkEducation(doc),
    checkDates(doc),
    checkLength(doc),
  ];
  return {
    version: FILE_CHECK_VERSION,
    score: sections.reduce((sum, entry) => sum + entry.points, 0),
    sections,
  };
}
