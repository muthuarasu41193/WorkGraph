import type { ResumeDocument } from "../resume-studio/schema";
import type { Evidence } from "./types";

function clean(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/**
 * The lines a rating may cite. Hidden sections are left out: they are not printed,
 * so they cannot show that the resume covers something.
 */
export function buildEvidence(doc: ResumeDocument): Evidence[] {
  const lines: Evidence[] = [];
  for (const section of doc.sections) {
    if (section.hidden) continue;
    for (const item of section.items) {
      const head = [item.heading, item.subheading].map(clean).filter(Boolean).join(", ");
      if (head) lines.push({ id: `${item.id}:head`, text: head });
      for (const bullet of item.bullets) {
        const text = clean(bullet.text);
        if (text) lines.push({ id: bullet.id, text });
      }
      const tags = item.tags.map(clean).filter(Boolean).join(", ");
      if (tags) lines.push({ id: `${item.id}:tags`, text: tags });
    }
  }
  return lines;
}

export function formatEvidenceForPrompt(lines: Evidence[]): string {
  return lines.map((line) => `${line.id}: ${line.text}`).join("\n");
}
