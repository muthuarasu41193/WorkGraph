/**
 * A posting split at its own headings, so it can be read in parts. Nothing is rewritten or generated:
 * a posting with no headings stays one untitled part. Safe to import from the browser.
 */
import { textLines } from "./job-summary";

export type Block = { bullet: boolean; text: string };
export type JobSection = { title: string | null; blocks: Block[] };
/** A field the source wrote above the posting, such as "Type: Full-time". */
export type SourceDetail = { label: string; value: string };
export type JobPosting = { details: SourceDetail[]; sections: JobSection[] };

const HEADING_MAX_CHARS = 70;
const HEADING_MAX_WORDS = 9;
const BULLET = /^(?:[•·◦▪●‣*-]|\d{1,2}[.)])\s+/;
const HEADING_WORDS =
  /^(?:about\b|responsibilit|requirements?\b|qualifications?\b|(?:minimum|basic|preferred|required|key|your|desired) (?:qualifications?|requirements?|skills?|responsibilities)|what (?:you|we)\b|who (?:you are|we are)\b|nice[- ]to[- ]have|bonus points?\b|benefits\b|perks\b|(?:the )?role\b|your (?:role|mission|impact|profile|tasks)\b|key duties|in this role|why join|deine aufgaben|aufgaben\b|dein profil|wir bieten)/i;

function isHeading(line: string): boolean {
  if (line.length > HEADING_MAX_CHARS || BULLET.test(line) || /[.!?,;]$/.test(line)) return false;
  if (line.split(" ").length > HEADING_MAX_WORDS) return false;
  const allCaps = line === line.toUpperCase() && /\p{Lu}{3}/u.test(line) && !/\d/.test(line); // not a reference code
  return allCaps || line.endsWith(":") || HEADING_WORDS.test(line);
}

/*
 * Some listings were stored as one long line. The words are kept; only line breaks are added.
 */
const FLAT_LINE_MIN = 600;
const PARAGRAPH_MAX = 320;
const WHOLE_LINE_MAX = 120;

const FIELD = /^(Tags|Types|Type|Category|Industry|Level)\s*:\s*/i;
const NEXT_FIELD = /\s(?=(?:Tags|Types|Type|Category|Industry|Level)\s*:)/i;
const TYPE_WORD = "(?:full[- ]?time|part[- ]?time|contract(?:or)?|internship|freelance|temporary)";
const KNOWN_VALUE: Record<string, RegExp> = {
  type: new RegExp(String.raw`^${TYPE_WORD}(?:\s*,\s*${TYPE_WORD})*(?=\s|$)`, "i"),
  level: /^(?:senior|midweight|mid[- ]level|junior|entry[- ]level|any|director|executive|lead|manager)(?=\s|$)/i,
  category: /^[^()]{1,60}\([a-z0-9-]+\)/i,
};

/** Headings as job boards write them. Matched only at the start of a sentence, with this capitalisation. */
const HEADINGS = [
  "Who We Are", "Who we are", "About Us", "About us", "About the Role", "About the role", "About the Team",
  "About the team", "About the Job", "Company Overview", "Company Description", "Job Description", "Job Summary",
  "The Role", "Your Role", "Your role", "What You'll Do", "What you'll do", "What You Will Do", "What you will do",
  "What You’ll Do", "What you’ll do", "What You Bring", "What you bring", "What We Offer", "What we offer",
  "What We're Looking For", "What we're looking for", "What We’re Looking For", "What we’re looking for",
  "Responsibilities", "Key Responsibilities", "Your Responsibilities", "Your Tasks", "Your tasks", "Requirements",
  "Qualifications", "Preferred Qualifications", "Minimum Qualifications", "Your Profile", "Your profile",
  "Who You Are", "Who you are", "Nice to Have", "Nice to have", "Benefits", "Perks", "Why Join Us", "Why join us",
  "Deine Aufgaben", "Dein Profil", "Wir bieten",
  "Role Overview", "About the Opportunity", "What You'll Be Doing", "What you'll be doing", "What You’ll Be Doing",
  "What you’ll be doing", "What We Look For In You", "What we are looking for", "What We Are Looking For",
  "Your responsibilities will include", "It will be an added bonus if you have", "Perks & Benefits", "Benefits & Perks",
].sort((a, b) => b.length - a.length);
const HEADING_IN_TEXT = new RegExp(
  String.raw`(^|[.!?:)]\s+|\n)(${HEADINGS.join("|")})(?::\s*|\s+(?=[\p{Lu}•\n])|\s*$)`,
  "gu",
);
const SENTENCE_END = /(?<=[.!?])\s+(?=[\p{Lu}“"(])/u;
const INLINE_BULLET = /\s+(?=[•●▪]\s)/;

function cleanValue(value: string): string {
  return value
    .replace(/^\[|\]$/g, "")
    .replace(/(^|,\s*)['"]|['"](?=,|$)/g, "$1")
    .replace(/\s*\([a-z0-9-]+\)$/, "")
    .trim();
}

/** The value of the field that opens `rest`, or null when there is no telling where it ends. */
function fieldValue(field: string, rest: string): string | null {
  const list = /^\[[^\]]*\]/.exec(rest)?.[0];
  if (list) return list;
  const next = rest.search(NEXT_FIELD);
  if (next > 0 && next <= WHOLE_LINE_MAX) return rest.slice(0, next);
  if (rest.length <= WHOLE_LINE_MAX) return rest;
  const known = KNOWN_VALUE[field === "types" ? "type" : field]?.exec(rest)?.[0];
  if (known) return known;
  const heading = new RegExp(String.raw`\s(?=(?:${HEADINGS.join("|")})\b)`).exec(rest)?.index;
  return heading !== undefined && heading <= WHOLE_LINE_MAX ? rest.slice(0, heading) : null;
}

function takeDetails(lines: string[]): SourceDetail[] {
  const details: SourceDetail[] = [];
  while (lines.length) {
    const match = FIELD.exec(lines[0]);
    if (!match) break;
    const rest = lines[0].slice(match[0].length);
    const field = match[1].toLowerCase();
    const raw = fieldValue(field, rest);
    if (raw === null) break;
    const value = cleanValue(raw);
    const label = field === "types" || field === "type" ? "Job type" : match[1][0].toUpperCase() + field.slice(1);
    if (value) details.push({ label, value });
    const after = rest.slice(raw.length).trim();
    if (after) lines[0] = after;
    else lines.shift();
  }
  return details;
}

/** Sentences gathered into paragraphs short enough to read. */
function paragraphs(text: string): string[] {
  const out: string[] = [];
  for (const sentence of text.split(SENTENCE_END)) {
    const last = out[out.length - 1];
    if (last && last.length + sentence.length < PARAGRAPH_MAX) out[out.length - 1] = `${last} ${sentence}`;
    else out.push(sentence);
  }
  return out;
}

/** A board's teaser ("… ") in front of the text it was cut from is shown once. */
function dropTeaser(line: string): string {
  const cut = line.indexOf("… ");
  if (cut < 0 || cut > FLAT_LINE_MIN) return line;
  const letters = (text: string) => text.replace(/[^\p{L}\p{N}]/gu, "").slice(0, 30);
  const rest = line.slice(cut + 2);
  return letters(rest) === letters(line) ? rest : line;
}

type Line = { text: string; heading: boolean };

function reflow(line: string): Line[] {
  if (line.length <= FLAT_LINE_MIN) return [{ text: line, heading: isHeading(line) }];
  const marked = line.replace(HEADING_IN_TEXT, "$1\n\u0002$2\n");
  return marked.split("\n").flatMap((part): Line[] => {
    const text = part.trim();
    if (!text) return [];
    if (text.startsWith("\u0002")) return [{ text: text.slice(1), heading: true }];
    return text.split(INLINE_BULLET).flatMap((piece) =>
      (BULLET.test(piece) ? [piece] : paragraphs(piece)).map((each) => ({ text: each, heading: false })),
    );
  });
}

export function parseJobPosting(raw: string): JobPosting {
  const lines = textLines(raw);
  const details = takeDetails(lines);
  const sections: JobSection[] = [{ title: null, blocks: [] }];
  for (const { text, heading } of lines.map(dropTeaser).flatMap(reflow)) {
    if (heading) sections.push({ title: text.replace(/\s*:$/, ""), blocks: [] });
    else sections[sections.length - 1].blocks.push({ bullet: BULLET.test(text), text: text.replace(BULLET, "") });
  }
  return { details, sections: sections.filter((section) => section.blocks.length > 0) };
}

export function parseJobSections(raw: string): JobSection[] {
  return parseJobPosting(raw).sections;
}

/** Keep the pattern in step with public.jobs_years and public.jobs_experience_level. */
const YEARS = /\b(\d{1,2})\s*(?:\+|plus|(?:-|–|to)\s*\d{1,2})?\s*(?:years?|yrs?)['’]?\s+(?:of\s+)?(?:[\p{L}-]+\s+){0,3}experience/iu;
const YEARS_MAX = 20;

/** The fewest years of experience a posting asks for, or null when it does not say. */
export function experienceYears(text: string): number | null {
  const years = Number(YEARS.exec(text)?.[1] ?? Number.NaN);
  return years >= 1 && years <= YEARS_MAX ? years : null;
}
