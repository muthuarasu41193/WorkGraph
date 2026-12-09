/**
 * Source lines for evidence-based tailoring, built from a ResumeDocument instead of profile text.
 * Line ids stay short (L1, L2, ...) because the verifier caps them; `refs` maps each back to its bullet
 * so an accepted suggestion edits that bullet and nothing else.
 */
import type { ResumeDocument } from "../resume-studio/schema";
import { TAILORING_RESUME_CHAR_CAP, type SourceDocument, type SourceLine } from "./source";

export type BulletRef = { sectionId: string; itemId: string; bulletId: string };

const MAX_SKILLS = 60;

function clean(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/** Visible, non-blank bullets in document order. Hidden sections are not printed, so they are not evidence. */
export function buildDocumentSource(
  doc: ResumeDocument,
  maxChars = TAILORING_RESUME_CHAR_CAP,
): { source: SourceDocument; refs: Map<string, BulletRef> } {
  const lines: SourceLine[] = [];
  const refs = new Map<string, BulletRef>();
  let size = 0;
  let truncated = false;

  outer: for (const section of doc.sections) {
    if (section.hidden) continue;
    for (const item of section.items) {
      for (const bullet of item.bullets) {
        const text = clean(bullet.text);
        if (!text) continue;
        if (size + text.length + 1 > maxChars) {
          truncated = true;
          break outer;
        }
        const index = lines.length + 1;
        const id = `L${index}`;
        lines.push({ id, text, index });
        refs.set(id, { sectionId: section.id, itemId: item.id, bulletId: bullet.id });
        size += text.length + 1;
      }
    }
  }

  return { source: { lines, text: lines.map((line) => line.text).join("\n"), truncated }, refs };
}

/** Tags the user already lists in printed sections: the skills the verifier may treat as theirs. */
export function documentSkills(doc: ResumeDocument): string[] {
  const seen = new Set<string>();
  const skills: string[] = [];
  for (const section of doc.sections) {
    if (section.hidden) continue;
    for (const item of section.items) {
      for (const tag of item.tags) {
        const value = clean(tag);
        const key = value.toLowerCase();
        if (!value || seen.has(key)) continue;
        seen.add(key);
        skills.push(value);
        if (skills.length >= MAX_SKILLS) return skills;
      }
    }
  }
  return skills;
}
