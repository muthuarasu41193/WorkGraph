import {
  RESUME_LIMITS,
  isSafeLink,
  type ResumeBullet,
  type ResumeDocument,
  type ResumeItem,
  type ResumeSection,
} from "./schema";

/**
 * Pure edits. Each returns a new document and never changes its argument.
 * A request that cannot apply (unknown id, out of range, over a cap, no change)
 * returns the same document reference, so callers can tell nothing happened.
 * Text length is bounded by the editor's inputs and checked again by the server.
 */

type Header = ResumeDocument["header"];
type ItemPatch = Partial<Pick<ResumeItem, "heading" | "subheading" | "start" | "end" | "current" | "tags">>;

function moveWithin<T>(list: readonly T[], from: number, to: number): T[] | null {
  const inRange = (index: number) => Number.isInteger(index) && index >= 0 && index < list.length;
  if (!inRange(from) || !inRange(to) || from === to) return null;
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

function withSection(
  doc: ResumeDocument,
  sectionId: string,
  change: (section: ResumeSection) => ResumeSection | null,
): ResumeDocument {
  const index = doc.sections.findIndex((section) => section.id === sectionId);
  if (index === -1) return doc;
  const next = change(doc.sections[index]);
  if (!next) return doc;
  return { ...doc, sections: doc.sections.map((section, at) => (at === index ? next : section)) };
}

function withItem(
  doc: ResumeDocument,
  sectionId: string,
  itemId: string,
  change: (item: ResumeItem) => ResumeItem | null,
): ResumeDocument {
  return withSection(doc, sectionId, (section) => {
    const index = section.items.findIndex((item) => item.id === itemId);
    if (index === -1) return null;
    const next = change(section.items[index]);
    if (!next) return null;
    return { ...section, items: section.items.map((item, at) => (at === index ? next : item)) };
  });
}

export function blankItem(id: string): ResumeItem {
  return { id, heading: "", subheading: "", start: "", end: "", current: false, bullets: [], tags: [] };
}

export function moveSection(doc: ResumeDocument, fromIndex: number, toIndex: number): ResumeDocument {
  const moved = moveWithin(doc.sections, fromIndex, toIndex);
  return moved ? { ...doc, sections: moved } : doc;
}

export function setSectionHidden(doc: ResumeDocument, sectionId: string, hidden: boolean): ResumeDocument {
  return withSection(doc, sectionId, (section) => (section.hidden === hidden ? null : { ...section, hidden }));
}

export function renameSection(doc: ResumeDocument, sectionId: string, title: string): ResumeDocument {
  const trimmed = title.trim().slice(0, RESUME_LIMITS.title);
  if (!trimmed) return doc;
  return withSection(doc, sectionId, (section) => (section.title === trimmed ? null : { ...section, title: trimmed }));
}

export function addCustomSection(doc: ResumeDocument, input: { id: string; title: string }): ResumeDocument {
  const title = input.title.trim().slice(0, RESUME_LIMITS.title);
  if (!title || doc.sections.length >= RESUME_LIMITS.sections) return doc;
  const section: ResumeSection = { id: input.id, type: "custom", title, hidden: false, items: [] };
  return { ...doc, sections: [...doc.sections, section] };
}

/** Only custom sections can be removed. The others can be hidden. */
export function removeSection(doc: ResumeDocument, sectionId: string): ResumeDocument {
  const target = doc.sections.find((section) => section.id === sectionId);
  if (!target || target.type !== "custom") return doc;
  return { ...doc, sections: doc.sections.filter((section) => section.id !== sectionId) };
}

export function updateHeader(doc: ResumeDocument, patch: Partial<Header>): ResumeDocument {
  return { ...doc, header: { ...doc.header, ...patch } };
}

export function addItem(doc: ResumeDocument, sectionId: string, item: ResumeItem): ResumeDocument {
  return withSection(doc, sectionId, (section) =>
    section.items.length >= RESUME_LIMITS.itemsPerSection ? null : { ...section, items: [...section.items, item] },
  );
}

export function updateItem(doc: ResumeDocument, sectionId: string, itemId: string, patch: ItemPatch): ResumeDocument {
  return withItem(doc, sectionId, itemId, (item) => ({ ...item, ...patch }));
}

export function removeItem(doc: ResumeDocument, sectionId: string, itemId: string): ResumeDocument {
  return withSection(doc, sectionId, (section) =>
    section.items.some((item) => item.id === itemId)
      ? { ...section, items: section.items.filter((item) => item.id !== itemId) }
      : null,
  );
}

export function moveBullet(
  doc: ResumeDocument,
  sectionId: string,
  itemId: string,
  fromIndex: number,
  toIndex: number,
): ResumeDocument {
  return withItem(doc, sectionId, itemId, (item) => {
    const moved = moveWithin(item.bullets, fromIndex, toIndex);
    return moved ? { ...item, bullets: moved } : null;
  });
}

export function updateBullet(
  doc: ResumeDocument,
  sectionId: string,
  itemId: string,
  bulletId: string,
  text: string,
): ResumeDocument {
  return withItem(doc, sectionId, itemId, (item) => {
    const current = item.bullets.find((bullet) => bullet.id === bulletId);
    if (!current || current.text === text) return null;
    return { ...item, bullets: item.bullets.map((bullet) => (bullet.id === bulletId ? { ...bullet, text } : bullet)) };
  });
}

export function addBullet(
  doc: ResumeDocument,
  sectionId: string,
  itemId: string,
  bullet: ResumeBullet,
): ResumeDocument {
  return withItem(doc, sectionId, itemId, (item) =>
    item.bullets.length >= RESUME_LIMITS.bulletsPerItem ? null : { ...item, bullets: [...item.bullets, bullet] },
  );
}

export function removeBullet(doc: ResumeDocument, sectionId: string, itemId: string, bulletId: string): ResumeDocument {
  return withItem(doc, sectionId, itemId, (item) =>
    item.bullets.some((bullet) => bullet.id === bulletId)
      ? { ...item, bullets: item.bullets.filter((bullet) => bullet.id !== bulletId) }
      : null,
  );
}

function squash(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/**
 * Applies an accepted rewrite to one bullet. `expectedOldText` is the line the model was shown; if the
 * user has edited the bullet since, the suggestion no longer fits and nothing changes.
 */
export function replaceBulletText(
  doc: ResumeDocument,
  bulletId: string,
  text: string,
  expectedOldText: string,
): ResumeDocument {
  const next = text.trim();
  if (!next || next.length > RESUME_LIMITS.bulletText) return doc;
  for (const section of doc.sections) {
    for (const item of section.items) {
      const bullet = item.bullets.find((entry) => entry.id === bulletId);
      if (!bullet) continue;
      if (squash(bullet.text) !== squash(expectedOldText)) return doc;
      if (squash(bullet.text) === squash(next)) return doc;
      return updateBullet(doc, section.id, item.id, bulletId, next);
    }
  }
  return doc;
}

/**
 * Adds a skill the user has confirmed they have. It goes into the skills section (made if missing),
 * never twice, and the section's visibility is left as the user set it.
 */
export function addSkill(doc: ResumeDocument, skill: string, newId: () => string): ResumeDocument {
  const value = squash(skill).slice(0, RESUME_LIMITS.tagChars);
  if (!value) return doc;
  const skillSections = doc.sections.filter((section) => section.type === "skills");
  const known = new Set(skillSections.flatMap((section) => section.items.flatMap((item) => item.tags.map((tag) => squash(tag).toLowerCase()))));
  if (known.has(value.toLowerCase())) return doc;

  const section = skillSections[0];
  if (!section) {
    if (doc.sections.length >= RESUME_LIMITS.sections) return doc;
    const created: ResumeSection = {
      id: newId(),
      type: "skills",
      title: "Skills",
      hidden: false,
      items: [{ ...blankItem(newId()), tags: [value] }],
    };
    return { ...doc, sections: [...doc.sections, created] };
  }

  const room = section.items.find((item) => item.tags.length < RESUME_LIMITS.tagsPerItem);
  if (room) return updateItem(doc, section.id, room.id, { tags: [...room.tags, value] });
  return addItem(doc, section.id, { ...blankItem(newId()), tags: [value] });
}

export type History = { past: ResumeDocument[]; present: ResumeDocument; future: ResumeDocument[] };

const HISTORY_LIMIT = 50;

export function startHistory(doc: ResumeDocument): History {
  return { past: [], present: doc, future: [] };
}

/** A new edit becomes the present. The redo stack is dropped, and a commit that changes nothing is ignored. */
export function commit(history: History, next: ResumeDocument): History {
  if (next === history.present) return history;
  return { past: [...history.past, history.present].slice(-HISTORY_LIMIT), present: next, future: [] };
}

/** Swaps the present for a newer version of the same edit, so a run of typing is one undo step. */
export function replacePresent(history: History, next: ResumeDocument): History {
  if (next === history.present) return history;
  return { ...history, present: next, future: [] };
}

export function undo(history: History): History {
  const previous = history.past[history.past.length - 1];
  if (!previous) return history;
  return { past: history.past.slice(0, -1), present: previous, future: [history.present, ...history.future] };
}

export function redo(history: History): History {
  const [next, ...rest] = history.future;
  if (!next) return history;
  return { past: [...history.past, history.present], present: next, future: rest };
}

/**
 * The copy of the document that is sent to the server. A link still being typed (blank, or no
 * https:// yet) would make the whole save fail, so it stays in the editor and is left out of the save.
 */
export function withoutUnsavableLinks(doc: ResumeDocument): ResumeDocument {
  const links = doc.header.links.filter((link) => isSafeLink(link.url));
  return links.length === doc.header.links.length ? doc : { ...doc, header: { ...doc.header, links } };
}
