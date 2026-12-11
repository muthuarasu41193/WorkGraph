import { addSkill, replaceBulletText } from "./edit";
import type { ResumeDocument } from "./schema";

/** One verified suggestion from POST /api/tailoring, tied to a bullet in the document. */
export type TailorSuggestion = {
  sourceId: string;
  bulletId: string;
  rewrite: string;
  jobRequirement: string;
  sourceText: string;
};

export type TailorGap = { requirement: string; tip: string };

export type TailorResult = { suggestions: TailorSuggestion[]; gaps: TailorGap[]; privacy: string | null };

const MAX_SKILL_WORDS = 3;
const MAX_SKILL_CHARS = 40;

function squash(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function currentBulletText(doc: ResumeDocument, bulletId: string): string | null {
  for (const section of doc.sections) {
    for (const item of section.items) {
      const bullet = item.bullets.find((entry) => entry.id === bulletId);
      if (bullet) return bullet.text;
    }
  }
  return null;
}

/** "changed" means the user edited or removed the line after the run, so the rewrite no longer fits it. */
export function suggestionStatus(doc: ResumeDocument, suggestion: TailorSuggestion): "ready" | "changed" {
  const current = currentBulletText(doc, suggestion.bulletId);
  return current !== null && squash(current) === squash(suggestion.sourceText) ? "ready" : "changed";
}

export function acceptSuggestion(doc: ResumeDocument, suggestion: TailorSuggestion): ResumeDocument {
  return replaceBulletText(doc, suggestion.bulletId, suggestion.rewrite, suggestion.sourceText);
}

/**
 * A gap that is a short tool or skill name can go to the skills list once the user says they have it.
 * A longer one is a description of experience: it needs the user's own bullet, so no button is offered.
 */
export function skillForGap(gap: TailorGap): string | null {
  const value = squash(gap.requirement);
  if (!value || value.length > MAX_SKILL_CHARS) return null;
  return value.split(" ").length <= MAX_SKILL_WORDS ? value : null;
}

export function addConfirmedSkill(doc: ResumeDocument, gap: TailorGap, newId: () => string): ResumeDocument {
  const skill = skillForGap(gap);
  return skill ? addSkill(doc, skill, newId) : doc;
}

/** Keeps only well-formed entries: the response is data from the network, not trusted shape. */
export function parseTailorResponse(data: unknown): TailorResult {
  const record = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  const text = (value: unknown) => (typeof value === "string" ? value : null);
  const suggestions: TailorSuggestion[] = [];
  for (const raw of Array.isArray(record.suggestions) ? record.suggestions : []) {
    const item = (raw ?? {}) as Record<string, unknown>;
    const [sourceId, bulletId, rewrite, jobRequirement, sourceText] = [
      text(item.sourceId),
      text(item.bulletId),
      text(item.rewrite),
      text(item.jobRequirement),
      text(item.sourceText),
    ];
    if (sourceId && bulletId && rewrite && sourceText) {
      suggestions.push({ sourceId, bulletId, rewrite, jobRequirement: jobRequirement ?? "", sourceText });
    }
  }
  const gaps: TailorGap[] = [];
  for (const raw of Array.isArray(record.gaps) ? record.gaps : []) {
    const item = (raw ?? {}) as Record<string, unknown>;
    const [requirement, tip] = [text(item.requirement), text(item.tip)];
    if (requirement && tip) gaps.push({ requirement, tip });
  }
  const privacy = text(record.privacy)?.trim();
  return { suggestions, gaps, privacy: privacy || null };
}
