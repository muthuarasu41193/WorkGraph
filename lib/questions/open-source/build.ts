/** Quality checks, duplicate removal and stable ids. */
import { createHash } from "node:crypto";

import { OPEN_SOURCES } from "./sources";
import type { OpenQuestionContent, OpenQuestionMeta, RawQuestion } from "./types";

/**
 * The same role and title always give the same id, so a later import updates nothing and adds
 * only what is new. A version-8 (custom) UUID made from a SHA-256.
 */
export function questionId(role: string, title: string): string {
  const hex = createHash("sha256").update(`open-source\n${role}\n${title}`).digest("hex");
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

const FILLER = new Set("a an and are be can do does explain describe how in is it of on the to what when why would you your between difference".split(" "));

function words(title: string): string[] {
  return title
    .toLowerCase()
    .replace(/['’]/g, "")
    .split(/[^a-z0-9+#=]+/)
    .filter((word) => word && !FILLER.has(word));
}

const length = (text: string) => [...text].length;

/** The database's own limits, so one bad row cannot fail a whole batch. */
export function passesQuality(q: RawQuestion): boolean {
  const checklist = q.checklist ?? [];
  return (
    length(q.title) >= 12 &&
    length(q.title) <= 200 &&
    words(q.title).length >= 1 &&
    length(q.body) >= 20 &&
    length(q.body) <= 8000 &&
    checklist.length <= 20 &&
    length(q.role) >= 2 &&
    length(q.topic) >= 2 &&
    length(q.topic) <= 60 &&
    /^https:\/\/github\.com\//.test(q.sourceUrl) &&
    !/\b(leetcode\.com|geeksforgeeks|glassdoor)\b/i.test(q.title)
  );
}

export type Bank = { index: OpenQuestionMeta[]; content: Record<string, OpenQuestionContent> };

/** Earlier entries win a duplicate, so pass the sources that have answers first. */
export function buildBank(raw: readonly RawQuestion[], previous?: Bank): Bank {
  const seen = new Set<string>();
  const bank: Bank = { index: [], content: {} };
  for (const question of raw) {
    if (!passesQuality(question)) continue;
    // Same meaningful words in any order is the same question.
    const key = [...new Set(words(question.title))].sort().join(" ");
    if (seen.has(key)) continue;
    seen.add(key);
    const { body, checklist = [], ...meta } = question;
    const id = questionId(meta.role, meta.title);
    bank.index.push({ id, ...meta });
    bank.content[id] = { body, checklist };
  }
  return previous ? keepPublished(bank, previous) : bank;
}

/**
 * Rows already loaded stay listed, or they would lose their credit. A question whose title changed
 * upstream (same source and text) keeps its old id and title. A source removed from the registry is
 * dropped.
 */
function keepPublished(next: Bank, previous: Bank): Bank {
  const ids = new Set(next.index.map((q) => q.id));
  const lost = previous.index.filter((q) => !ids.has(q.id) && q.source in OPEN_SOURCES);
  const textKey = (bank: Bank, q: OpenQuestionMeta) => `${q.source}\n${bank.content[q.id].body}`;
  const byText = new Map(lost.map((q) => [textKey(previous, q), q]));
  const known = new Set(previous.index.map((q) => q.id));
  const out: Bank = { index: [], content: {} };
  for (const q of next.index) {
    const old = known.has(q.id) ? undefined : byText.get(textKey(next, q));
    if (old) byText.delete(textKey(next, q));
    const meta = old ? { ...q, id: old.id, title: old.title, role: old.role } : q;
    out.index.push(meta);
    out.content[meta.id] = next.content[q.id];
  }
  for (const q of lost) {
    if (out.content[q.id]) continue;
    out.index.push(q);
    out.content[q.id] = previous.content[q.id];
  }
  return out;
}
