/**
 * My preparation: what a person marked on a question, who may mark it, and how the page
 * groups it. The database and the access checks are passed in, so this tests without either.
 */
import { z } from "zod";

export const PREP_NOTE_MAX = 4000;
export const PREP_STATUSES = ["done", "revise"] as const;
export type PrepStatus = (typeof PREP_STATUSES)[number];

export type PrepTarget =
  | { kind: "bank"; questionId: string; experienceId?: undefined }
  | { kind: "guide"; questionId: string; experienceId: string };

export type PrepState = {
  bookmarked: boolean;
  status: PrepStatus | null;
  note: string;
  lastSeenAt: string | null;
};

export type PrepItem = PrepTarget & PrepState & { updatedAt: string };

export const EMPTY_PREP_STATE: PrepState = { bookmarked: false, status: null, note: "", lastSeenAt: null };

export const prepKey = (target: PrepTarget): string =>
  `${target.kind}:${target.experienceId ?? ""}:${target.questionId}`;

export const prepSchema = z
  .object({
    kind: z.enum(["bank", "guide"]),
    experienceId: z.string().uuid().optional(),
    questionId: z.string().regex(/^[a-z0-9_-]{4,60}$/i),
    bookmarked: z.boolean().optional(),
    status: z.enum(PREP_STATUSES).nullable().optional(),
    note: z.string().max(PREP_NOTE_MAX).optional(),
    /** The question was opened. Drives "Continue where you left off". */
    seen: z.literal(true).optional(),
  })
  .strict()
  .refine((value) => (value.kind === "guide") === Boolean(value.experienceId), "A guide question names its guide.")
  .refine((value) => value.kind === "guide" || z.string().uuid().safeParse(value.questionId).success, "Unknown question.")
  .refine(
    (value) => [value.bookmarked, value.status, value.note, value.seen].some((change) => change !== undefined),
    "Nothing to save.",
  );

export type PrepInput = z.infer<typeof prepSchema>;

export type PrepChanges = Partial<PrepState>;

export type PrepStore = {
  /** Creates the row if needed and changes only the fields given. */
  save(userId: string, target: PrepTarget, changes: PrepChanges): Promise<void>;
  /** Changes a row that exists. Never creates one. */
  clear(userId: string, target: PrepTarget, changes: PrepChanges): Promise<void>;
};

export type PrepAccessDeps = {
  bank(userId: string, questionId: string): Promise<boolean>;
  /** Null when this person cannot see the guide at all. */
  guide(userId: string, experienceId: string): Promise<{ unlocked: boolean; questionIds: string[] } | null>;
};

export async function canOpenPrepTarget(userId: string, target: PrepTarget, deps: PrepAccessDeps): Promise<boolean> {
  if (target.kind === "bank") return deps.bank(userId, target.questionId);
  const guide = await deps.guide(userId, target.experienceId);
  return Boolean(guide?.unlocked && guide.questionIds.includes(target.questionId));
}

export type SavePrepDeps = {
  store: PrepStore;
  canOpen(userId: string, target: PrepTarget): Promise<boolean>;
  now?: () => Date;
};

/** `userId` comes from the session. Removing a mark needs no access; adding one does. */
export async function savePrep(
  userId: string,
  input: PrepInput,
  deps: SavePrepDeps,
): Promise<{ state: "ok" | "locked" }> {
  const { kind, questionId, experienceId, seen, ...marks } = input;
  const target = (kind === "guide" ? { kind, questionId, experienceId } : { kind, questionId }) as PrepTarget;
  const changes: PrepChanges = { ...marks };
  if (changes.note !== undefined) changes.note = changes.note.trim();
  if (seen) changes.lastSeenAt = (deps.now?.() ?? new Date()).toISOString();

  const adds = Boolean(seen || changes.bookmarked || changes.status || changes.note);
  if (!adds) {
    await deps.store.clear(userId, target, changes);
    return { state: "ok" };
  }
  if (!(await deps.canOpen(userId, target))) return { state: "locked" };
  await deps.store.save(userId, target, changes);
  return { state: "ok" };
}

/** Undoes one failed save on screen without undoing what was saved since. */
export function revertPrep(current: PrepState, before: PrepState, failed: Partial<PrepState>): PrepState {
  const restored = Object.fromEntries(Object.keys(failed).map((key) => [key, before[key as keyof PrepState]]));
  return { ...current, ...restored };
}

/** What the page knows about a marked question today. */
export type PrepCatalogEntry = {
  /** Null while the person cannot open the question, so paid text never travels. */
  title: string | null;
  context: string;
  href: string;
  topic: string;
  locked: boolean;
};

/** `entry` is null when the question or its guide is gone. */
export type PrepRow = PrepItem & { entry: PrepCatalogEntry | null };

export type Preparation = {
  continueItem: PrepRow | null;
  revise: PrepRow[];
  saved: PrepRow[];
  completed: PrepRow[];
  /** Topics of the questions marked for revision. */
  topics: { topic: string; toRevise: number }[];
};

export function buildPreparation(items: PrepItem[], catalog: Map<string, PrepCatalogEntry>): Preparation {
  const rows: PrepRow[] = items.map((item) => ({ ...item, entry: catalog.get(prepKey(item)) ?? null }));
  const seen = rows
    .filter((row) => row.lastSeenAt && row.entry && !row.entry.locked)
    .sort((a, b) => Date.parse(b.lastSeenAt ?? "") - Date.parse(a.lastSeenAt ?? ""));
  const revise = rows.filter((row) => row.status === "revise");
  const counts = new Map<string, number>();
  for (const { entry } of revise) {
    if (entry?.topic) counts.set(entry.topic, (counts.get(entry.topic) ?? 0) + 1);
  }
  return {
    continueItem: seen[0] ?? null,
    revise,
    saved: rows.filter((row) => row.bookmarked || row.note),
    completed: rows.filter((row) => row.status === "done"),
    topics: [...counts]
      .map(([topic, toRevise]) => ({ topic, toRevise }))
      .sort((a, b) => b.toRevise - a.toRevise || a.topic.localeCompare(b.topic)),
  };
}
