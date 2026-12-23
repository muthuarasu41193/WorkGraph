/**
 * Loads the bundled bank into the live tables. Insert-only: an existing row is never rewritten,
 * so edits and takedowns by staff stay. Safe to run again, and by two servers at once.
 */
import { OPEN_BANK } from "./sources";
import type { Bank } from "./build";

export type ExistingRow = { id: string; status: string; createdAt: string; updatedAt: string };

export type QuestionInsert = {
  id: string;
  company_slug: string;
  title: string;
  role: string;
  round: string;
  topic: string;
  difficulty: string;
  label: "practice";
  origin: "seed";
  status: "draft";
};

export type ContentInsert = { question_id: string; body: string; checklist: string[] };

export type OpenBankDb = {
  /** Every row under the open bank's company, drafts included. */
  existing(): Promise<ExistingRow[]>;
  contentIds(): Promise<string[]>;
  ensureCompany(slug: string, name: string): Promise<void>;
  insertQuestions(rows: QuestionInsert[]): Promise<void>;
  insertContent(rows: ContentInsert[]): Promise<void>;
  /** The current rows for these ids. */
  rows(ids: string[]): Promise<ExistingRow[]>;
  /** Draft rows only. Must move updated_at, which is how a later run knows it was published. */
  publish(ids: string[]): Promise<void>;
};

export const SYNC_BATCH = 100;

/** A draft nobody has touched since it was inserted: a run stopped part way. A takedown is not one. */
const neverPublished = (row: ExistingRow) => row.status === "draft" && row.createdAt === row.updatedAt;

export async function syncOpenBank(
  bank: Bank,
  db: OpenBankDb,
  pause: () => Promise<void> = async () => {},
): Promise<{ written: number }> {
  const rows = new Map((await db.existing()).map((row) => [row.id, row]));
  const content = new Set(await db.contentIds());
  const work = bank.index.filter((q) => {
    // Our own questions have no bundled text. The private seed loads them; this never touches them.
    if (!bank.content[q.id]) return false;
    const row = rows.get(q.id);
    return !row || !content.has(q.id) || neverPublished(row);
  });
  if (work.length === 0) return { written: 0 };

  await db.ensureCompany(OPEN_BANK.slug, OPEN_BANK.name);
  for (let start = 0; start < work.length; start += SYNC_BATCH) {
    const batch = work.slice(start, start + SYNC_BATCH);
    const missing = batch.filter((q) => !rows.has(q.id));
    if (missing.length) {
      await db.insertQuestions(
        missing.map((q) => ({
          id: q.id,
          company_slug: OPEN_BANK.slug,
          title: q.title,
          role: q.role,
          round: q.round,
          topic: q.topic,
          difficulty: q.difficulty,
          label: "practice",
          origin: "seed",
          // Published only once its text is in.
          status: "draft",
        })),
      );
    }
    const lacking = batch.filter((q) => !content.has(q.id));
    if (lacking.length) {
      await db.insertContent(lacking.map((q) => ({ question_id: q.id, ...bank.content[q.id] })));
    }
    // Read again: another server may have published one, and staff taken it down, since the start.
    const publish = (await db.rows(batch.map((q) => q.id))).filter(neverPublished).map((row) => row.id);
    if (publish.length) await db.publish(publish);
    await pause();
  }
  return { written: work.length };
}
