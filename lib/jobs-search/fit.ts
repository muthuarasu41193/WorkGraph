/**
 * What can honestly be compared between a viewer and a posting: skills, experience and industry.
 * No score is made up here; a comparison that cannot be computed is left out. Safe to import from the browser.
 */
import type { Profile } from "../types";
import { LEVELS, type Level } from "./filters";
import type { JobItem } from "./types";

/** The parts of the viewer's own profile the comparison reads. */
export type ViewerFit = { years: number | null; level: Level | null; text: string };

export type FitRow = { id: "experience" | "level" | "industry"; label: string; status: "met" | "gap" | "unknown"; text: string };

const TEXT_MAX = 4000;

/** Saved preference values look like "Senior (5-8yr)". */
const PREFERRED: Record<string, Level> = { Entry: "entry", Mid: "mid", Senior: "senior", Lead: "lead", Executive: "executive" };

export function viewerFit(
  profile: Pick<Profile, "headline" | "summary" | "years_of_experience" | "work_experience"> | null | undefined,
  preferences?: { experienceLevel?: string } | null,
): ViewerFit | null {
  if (!profile) return null;
  const work = (profile.work_experience ?? []).map((item) => [item.title, item.company, item.description].filter(Boolean).join(" "));
  return {
    // Zero is what a profile holds when nobody has said.
    years: profile.years_of_experience && profile.years_of_experience > 0 ? profile.years_of_experience : null,
    level: PREFERRED[(preferences?.experienceLevel ?? "").split(" ")[0]] ?? null,
    text: [profile.headline, profile.summary, ...work].filter(Boolean).join(" ").slice(0, TEXT_MAX),
  };
}

/** Other words people use for an industry, keyed by the word Wikidata's label contains. */
const INDUSTRY_SYNONYMS: Record<string, string[]> = {
  financial: ["finance", "fintech", "banking", "payments"],
  payment: ["payments", "fintech"],
  "health care": ["healthcare", "health tech", "medical"],
  software: ["software", "saas"],
  "artificial intelligence": ["artificial intelligence", "machine learning"],
  "e-commerce": ["ecommerce", "e-commerce"],
  education: ["education", "edtech"],
  video: ["gaming", "games"],
};

function mentions(text: string, term: string): boolean {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "iu").test(text);
}

export const industryName = (industry: string) => industry.replace(/\s+industry$/i, "");

function industryRow(industries: string[], viewer: ViewerFit): FitRow | null {
  if (!industries.length) return null;
  const named = industries.map(industryName).join(", ");
  const terms = industries.flatMap((industry) => {
    const name = industryName(industry).toLowerCase();
    return [name, ...Object.entries(INDUSTRY_SYNONYMS).flatMap(([key, words]) => (name.includes(key) ? words : []))];
  });
  const hit = terms.find((term) => mentions(viewer.text, term));
  return hit
    ? { id: "industry", label: "Industry", status: "met", text: `${named}. Your profile mentions ${hit}.` }
    : { id: "industry", label: "Industry", status: "unknown", text: `${named}. Your profile does not mention it.` };
}

function experienceRow(years: number | null, viewer: ViewerFit): FitRow | null {
  if (!years) return null;
  const asked = `Asks for ${years}+ years.`;
  if (viewer.years === null) return { id: "experience", label: "Experience", status: "unknown", text: `${asked} Your profile does not say how many you have.` };
  return { id: "experience", label: "Experience", status: viewer.years >= years ? "met" : "gap", text: `${asked} Your profile says ${viewer.years}.` };
}

function levelRow(level: Level | null, viewer: ViewerFit): FitRow | null {
  if (!level || !viewer.level) return null;
  return level === viewer.level
    ? { id: "level", label: "Level", status: "met", text: `${LEVELS[level]}, the level you prefer.` }
    : { id: "level", label: "Level", status: "gap", text: `This reads as ${LEVELS[level]}; you prefer ${LEVELS[viewer.level]}.` };
}

export function jobFit(job: Pick<JobItem, "years" | "level">, viewer: ViewerFit | null, industries: string[] = []): FitRow[] {
  if (!viewer) return [];
  return [experienceRow(job.years, viewer), levelRow(job.level, viewer), industryRow(industries, viewer)].filter((row): row is FitRow => row !== null);
}
