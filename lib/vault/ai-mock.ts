/**
 * Text mock interview: pick questions, ask one at a time, show points covered and missed at the
 * end. One use of the allowance per session, one AI call per question at most. Logic only.
 */
import { z } from "zod";

import {
  dailyStop,
  evaluate,
  isRefused,
  providerFailed,
  storablePoints,
  takeUse,
  type AiDeps,
  type Capped,
  type Feedback,
  type Limited,
} from "./ai";
import type { PrepTarget } from "./prep";
import { QUESTION_CATEGORIES, type QuestionCategory } from "./rounds";

export const MOCK_MAX_QUESTIONS = 10;
export const MOCK_COUNTS = [3, 5, 8, 10] as const;
export const MOCK_MINUTES = [10, 20, 30] as const;
export const MOCK_LEVELS = ["any", "fresher", "experienced"] as const;
const DIFFICULTIES = ["easy", "medium", "hard"] as const;

export type MockLevel = (typeof MOCK_LEVELS)[number];
type Difficulty = (typeof DIFFICULTIES)[number];

export const mockSettingsSchema = z
  .object({
    role: z.string().trim().max(120).optional(),
    level: z.enum(MOCK_LEVELS),
    category: z.enum(["any", ...QUESTION_CATEGORIES]),
    difficulty: z.enum(["any", ...DIFFICULTIES]),
    count: z.number().int().min(1).max(MOCK_MAX_QUESTIONS),
    minutes: z.number().int().min(5).max(60),
    /** Practise one guide only. */
    experienceId: z.string().uuid().optional(),
    topic: z.string().trim().max(120).optional(),
  })
  .strict();

export type MockSettings = z.infer<typeof mockSettingsSchema>;

/** A question the person can open, without its text. */
export type PoolQuestion = {
  target: PrepTarget;
  role: string;
  /** "any" when the guide or question does not say. */
  level: MockLevel;
  category: QuestionCategory;
  difficulty: Difficulty | null;
  topic: string;
};

export type MockQuestion = Pick<PoolQuestion, "target" | "topic">;
export type MockSession = {
  id: string;
  useId: string | null;
  settings: MockSettings;
  questions: MockQuestion[];
  startedAt?: string;
};

export type MockRow = {
  position: number;
  state: "pending" | "done" | "skipped" | "failed";
  covered: string[];
  missed: string[];
  topic: string;
};

export type MockDeps = AiDeps & {
  /** Questions this person can open, from one guide when named. */
  pool(userId: string, experienceId?: string): Promise<PoolQuestion[]>;
  createSession(userId: string, session: Omit<MockSession, "id">): Promise<string>;
  /** Null unless it is this person's. */
  session(userId: string, id: string): Promise<MockSession | null>;
  answers(userId: string, sessionId: string): Promise<MockRow[]>;
  /** False when this question is already answered or being answered. */
  claim(userId: string, sessionId: string, position: number, question: MockQuestion): Promise<boolean>;
  finish(
    userId: string,
    sessionId: string,
    position: number,
    result: Pick<MockRow, "state" | "covered" | "missed">,
  ): Promise<void>;
  unclaim(userId: string, sessionId: string, position: number): Promise<void>;
};

export function pickQuestions(pool: PoolQuestion[], settings: MockSettings, random: () => number): PoolQuestion[] {
  const role = settings.role?.toLowerCase();
  const topic = settings.topic?.toLowerCase();
  const matches = pool.filter(
    (q) =>
      (!role || q.role.toLowerCase().includes(role)) &&
      (!topic || q.topic.toLowerCase() === topic) &&
      (settings.level === "any" || q.level === "any" || q.level === settings.level) &&
      (settings.category === "any" || q.category === settings.category) &&
      (settings.difficulty === "any" || q.difficulty === settings.difficulty),
  );
  for (let i = matches.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [matches[i], matches[j]] = [matches[j], matches[i]];
  }
  return matches.slice(0, settings.count);
}

export type StartReply =
  | { state: "ok"; id: string }
  | { state: "empty" }
  | { state: "refused" }
  | Limited
  | Capped;

export async function startMock(
  userId: string,
  settings: MockSettings,
  deps: MockDeps,
  random: () => number = Math.random,
): Promise<StartReply> {
  const picked = pickQuestions(await deps.pool(userId, settings.experienceId), settings, random);
  if (!picked.length) return { state: "empty" };
  const use = await takeUse(userId, "mock", deps);
  if (use.state !== "held") return use;
  try {
    const id = await deps.createSession(userId, {
      useId: use.useId,
      settings,
      questions: picked.map(({ target, topic }) => ({ target, topic })),
    });
    return { state: "ok", id };
  } catch (error) {
    await deps.release(userId, use.useId);
    throw error;
  }
}

/** The first question without an outcome. Questions are taken strictly in order. */
function nextPosition(session: MockSession, rows: MockRow[]): number {
  const closed = new Set(rows.filter((row) => row.state !== "pending").map((row) => row.position));
  const next = session.questions.findIndex((_, i) => !closed.has(i));
  return next === -1 ? session.questions.length : next;
}

export type MockSummary = { covered: number; points: number; answered: number; skipped: number; next: string };

function summarize(rows: MockRow[]): MockSummary {
  const done = rows.filter((row) => row.state === "done");
  const missedByTopic = new Map<string, number>();
  for (const row of done) {
    if (row.missed.length) missedByTopic.set(row.topic, (missedByTopic.get(row.topic) ?? 0) + row.missed.length);
  }
  const weakest = [...missedByTopic].sort((a, b) => b[1] - a[1])[0];
  const next = !done.length
    ? "Answer at least one question to get a suggestion."
    : weakest
      ? `Practise ${weakest[0] || "these questions"} next: it has the most points you missed.`
      : "You covered every point listed. Try a harder difficulty next.";
  const covered = done.reduce((sum, row) => sum + row.covered.length, 0);
  return {
    covered,
    points: covered + done.reduce((sum, row) => sum + row.missed.length, 0),
    answered: done.length,
    skipped: rows.filter((row) => row.state === "skipped" || row.state === "failed").length,
    next,
  };
}

export type MockOutcome = {
  /** Null when the person can no longer open the question; its points are then held back too. */
  question: string | null;
  state: MockRow["state"];
  covered: string[];
  missed: string[];
};

export type MockView = { id: string; useId: string | null; minutes: number; total: number; startedAt?: string } & (
  | { done: false; position: number; question: string | null }
  | { done: true; summary: MockSummary; outcomes: MockOutcome[] }
);

export async function mockView(userId: string, id: string, deps: MockDeps): Promise<MockView | null> {
  const session = await deps.session(userId, id);
  if (!session) return null;
  const rows = await deps.answers(userId, id);
  const total = session.questions.length;
  const { useId, startedAt } = session;
  const base = { id: session.id, useId, startedAt, minutes: session.settings.minutes, total };
  const text = async (target: PrepTarget) => {
    const source = await deps.source(userId, target);
    return source.state === "open" ? source.grounding.question : null;
  };
  const position = nextPosition(session, rows);
  if (position < total) return { ...base, done: false, position, question: await text(session.questions[position].target) };

  const byPosition = new Map(rows.map((row) => [row.position, row]));
  const outcomes = await Promise.all(
    session.questions.map(async ({ target }, i): Promise<MockOutcome> => {
      const question = await text(target);
      const row = byPosition.get(i);
      return {
        question,
        state: row?.state ?? "skipped",
        covered: question === null ? [] : (row?.covered ?? []),
        missed: question === null ? [] : (row?.missed ?? []),
      };
    }),
  );
  return { ...base, done: true, summary: summarize(rows), outcomes };
}

export type AnswerReply =
  /** `finished` is set on the reply that closes the interview. */
  | { state: "ok"; feedback: Feedback | null; finished?: { total: number } }
  | { state: "not_found" }
  | { state: "locked" }
  | { state: "refused" }
  | { state: "out_of_turn" }
  | Capped
  | { state: "failed" };

const NOTHING = { covered: [], missed: [] };

/** `answer` null skips the question. */
export async function answerMock(
  userId: string,
  id: string,
  position: number,
  answer: string | null,
  deps: MockDeps,
): Promise<AnswerReply> {
  const session = await deps.session(userId, id);
  if (!session) return { state: "not_found" };
  const rows = await deps.answers(userId, id);
  const question = session.questions[position];
  if (!question || position !== nextPosition(session, rows)) return { state: "out_of_turn" };

  const total = session.questions.length;
  const last = position === total - 1 ? { finished: { total } } : {};

  if (answer === null) {
    if (!(await deps.claim(userId, id, position, question))) return { state: "out_of_turn" };
    await deps.finish(userId, id, position, { state: "skipped", ...NOTHING });
    return { state: "ok", feedback: null, ...last };
  }

  const source = await deps.source(userId, question.target);
  if (source.state !== "open") return { state: source.state };
  const entitlement = await deps.entitlement(userId);
  // A failed check is temporary; "refused" would invite a skip, which cannot be undone.
  if (entitlement.reason === "unavailable") return { state: "unavailable" };
  if (isRefused(entitlement)) return { state: "refused" };
  // A mock is up to ten calls on one use, so each answer is checked against the day's ceiling.
  const stopped = await dailyStop(userId, entitlement, deps);
  if (stopped) return stopped;
  if (!(await deps.claim(userId, id, position, question))) return { state: "out_of_turn" };

  let result: Feedback | null = null;
  try {
    result = await evaluate(userId, source.grounding, answer, "mock", deps);
  } catch (error) {
    if (providerFailed(error)) {
      await deps.unclaim(userId, id, position);
      throw error;
    }
    // The provider rejected what the model wrote: close the question, as for an unreadable reply.
  }
  if (!result) {
    await deps.finish(userId, id, position, { state: "failed", ...NOTHING });
    return { state: "failed" };
  }
  await deps.finish(userId, id, position, {
    state: "done",
    covered: storablePoints(result.covered, answer),
    missed: storablePoints(result.missed, answer),
  });
  return { state: "ok", feedback: result, ...last };
}
