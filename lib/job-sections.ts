/**
 * A posting split at its own headings, so it can be read in parts. Nothing is rewritten or generated:
 * a posting with no headings stays one untitled part. Safe to import from the browser.
 */
import { descriptionLines } from "./job-summary";

export type Block = { bullet: boolean; text: string };
export type JobSection = { title: string | null; blocks: Block[] };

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

export function parseJobSections(raw: string): JobSection[] {
  const sections: JobSection[] = [{ title: null, blocks: [] }];
  for (const line of descriptionLines(raw)) {
    if (isHeading(line)) sections.push({ title: line.replace(/\s*:$/, ""), blocks: [] });
    else sections[sections.length - 1].blocks.push({ bullet: BULLET.test(line), text: line.replace(BULLET, "") });
  }
  return sections.filter((section) => section.blocks.length > 0);
}

/** Keep the pattern in step with public.jobs_years and public.jobs_experience_level. */
const YEARS = /\b(\d{1,2})\s*(?:\+|plus|(?:-|–|to)\s*\d{1,2})?\s*(?:years?|yrs?)['’]?\s+(?:of\s+)?(?:[\p{L}-]+\s+){0,3}experience/iu;
const YEARS_MAX = 20;

/** The fewest years of experience a posting asks for, or null when it does not say. */
export function experienceYears(text: string): number | null {
  const years = Number(YEARS.exec(text)?.[1] ?? Number.NaN);
  return years >= 1 && years <= YEARS_MAX ? years : null;
}
