/**
 * Question and round types kept inside `rounds_data`, and how they are read.
 * Reading a guide and saving it both go through here, so neither drops a field.
 */
import type { VaultDifficulty, VaultRound } from "@/lib/vault";

export const MAX_ROUNDS = 20;
export const MAX_QUESTIONS_PER_ROUND = 30;
export const MAX_TAGS = 20;
export const ROUND_TEXT_MAX = 10_000;
export const ROUND_LABEL_MAX = 120;

export const QUESTION_CATEGORIES = ["technical", "behavioural", "managerial", "other"] as const;
export type QuestionCategory = (typeof QUESTION_CATEGORIES)[number];

export const QUESTION_CATEGORY_LABELS: Record<QuestionCategory, string> = {
  technical: "Technical",
  behavioural: "Behavioural",
  managerial: "Managerial",
  other: "Other",
};

/** Optional long text on a question, in the order it is read. All plain text. */
export const QUESTION_FIELDS = [
  { key: "answered", label: "How I answered" },
  { key: "why", label: "Why they ask it" },
  { key: "expects", label: "What they expect" },
  { key: "structure", label: "How to structure an answer" },
  { key: "example", label: "Example strong answer" },
  { key: "mistakes", label: "Common mistakes" },
  { key: "follow_ups", label: "Follow-up questions" },
  { key: "concept", label: "Concept" },
  { key: "terms", label: "Terms to know" },
  { key: "code", label: "Code" },
  { key: "complexity", label: "Complexity" },
  { key: "alternatives", label: "Alternatives" },
  { key: "edge_cases", label: "Edge cases" },
  { key: "real_use", label: "Where it is used" },
  { key: "situation", label: "Situation" },
  { key: "task", label: "Task" },
  { key: "action", label: "Action" },
  { key: "result", label: "Result" },
  { key: "why_convincing", label: "Why it convinces" },
  { key: "decision", label: "Decision" },
  { key: "conflict", label: "Conflict" },
  { key: "team", label: "Team" },
  { key: "impact", label: "Business impact" },
  { key: "resources", label: "Resources" },
] as const;

export type QuestionTextKey = (typeof QUESTION_FIELDS)[number]["key"];

export type VaultQuestion = {
  /** Stable for the life of the guide. Bookmarks and notes hang on it. */
  id: string;
  question: string;
  /** Blank in a draft until the contributor chooses one. */
  category: QuestionCategory | "";
  difficulty?: VaultDifficulty;
  /** The skill the question evaluates. */
  skill?: string;
} & Partial<Record<QuestionTextKey, string>>;

const ROUND_LABEL_KEYS = ["name", "duration", "when", "format"];
const TAG_KEYS = ["topics", "skills"] as const;
const QUESTION_ID = /^[a-z0-9_-]{4,40}$/i;

type Raw = Record<string, unknown>;

const isRecord = (value: unknown): value is Raw => Boolean(value) && typeof value === "object";

function text(value: unknown, max = ROUND_TEXT_MAX): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

function isDifficulty(value: unknown): value is VaultDifficulty {
  return value === "easy" || value === "medium" || value === "hard";
}

function tags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => text(item, ROUND_LABEL_MAX).trim())
    .filter(Boolean)
    .slice(0, MAX_TAGS);
}

/** FNV-1a. The same question text gives the same id on every read. */
function hashId(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 0x01000193);
  }
  return `q-${(hash >>> 0).toString(36)}`;
}

const QUESTION_INPUT_KEYS = ["question", "category", "difficulty", "skill", ...QUESTION_FIELDS.map(({ key }) => key)];

/** Anything typed or chosen. A half written question is kept, so a draft resumes as it was left. */
export function questionHasContent(question: object): boolean {
  return QUESTION_INPUT_KEYS.some((key) => Boolean(text((question as Raw)[key]).trim()));
}

function rawQuestions(round: Raw): Raw[] {
  if (!Array.isArray(round.questions)) return [];
  return round.questions
    .filter((item): item is Raw => isRecord(item) && questionHasContent(item))
    .slice(0, MAX_QUESTIONS_PER_ROUND);
}

function readQuestion(raw: Raw, id: string): VaultQuestion {
  // Not chosen stays not chosen; a value that is no category reads as "other".
  const category = raw.category ? (QUESTION_CATEGORIES.find((value) => value === raw.category) ?? "other") : "";
  const question: VaultQuestion = { id, question: text(raw.question), category };
  if (isDifficulty(raw.difficulty)) question.difficulty = raw.difficulty;
  const skill = text(raw.skill, ROUND_LABEL_MAX);
  if (skill.trim()) question.skill = skill;
  for (const { key } of QUESTION_FIELDS) {
    const value = text(raw[key]);
    if (value.trim()) question[key] = value;
  }
  return question;
}

/** The round fields added after the first template. Empty ones are left out. */
function readExtras(raw: Raw, questions: VaultQuestion[]): Partial<VaultRound> {
  const extras: Partial<VaultRound> = {};
  const format = text(raw.format, ROUND_LABEL_MAX);
  if (format.trim()) extras.format = format;
  if (isDifficulty(raw.difficulty)) extras.difficulty = raw.difficulty;
  for (const key of TAG_KEYS) {
    const list = tags(raw[key]);
    if (list.length) extras[key] = list;
  }
  for (const key of ["advice", "tips"] as const) {
    const value = text(raw[key]);
    if (value.trim()) extras[key] = value;
  }
  if (questions.length) extras.questions = questions;
  return extras;
}

/**
 * Extra fields for each round, with question ids that do not repeat in a guide.
 * Stored ids are claimed first, so a new question can never take one.
 */
export function readRoundExtras(rounds: Raw[]): Partial<VaultRound>[] {
  const stored = new Set<string>();
  for (const question of rounds.flatMap(rawQuestions)) {
    if (typeof question.id === "string" && QUESTION_ID.test(question.id)) stored.add(question.id);
  }
  const used = new Set<string>();
  const claim = (raw: Raw): string => {
    const own = typeof raw.id === "string" && stored.has(raw.id) && !used.has(raw.id) ? raw.id : "";
    const derived = hashId(text(raw.question).trim());
    let id = own || derived;
    for (let copy = 2; !own && (used.has(id) || stored.has(id)); copy += 1) id = `${derived}-${copy}`;
    used.add(id);
    return id;
  };
  return rounds.map((round) =>
    readExtras(
      round,
      rawQuestions(round).map((raw) => readQuestion(raw, claim(raw))),
    ),
  );
}

function fieldLimit(key: string): number {
  return ROUND_LABEL_KEYS.includes(key) || key === "skill" ? ROUND_LABEL_MAX : ROUND_TEXT_MAX;
}

function longField(record: Raw): number | null {
  for (const [key, value] of Object.entries(record)) {
    if (typeof value === "string" && value.length > fieldLimit(key)) return fieldLimit(key);
  }
  return null;
}

/** Why one round cannot be saved whole, or null. */
export function roundProblem(round: Raw, position: number): string | null {
  const tooLong = (max: number) => `Round ${position} has a field over ${max} characters. Shorten it to save.`;
  const own = longField(round);
  if (own) return tooLong(own);
  for (const key of TAG_KEYS) {
    const list = round[key];
    if (!Array.isArray(list)) continue;
    if (list.length > MAX_TAGS) return `Round ${position} holds up to ${MAX_TAGS} ${key}.`;
    if (list.some((item) => typeof item === "string" && item.length > ROUND_LABEL_MAX)) {
      return tooLong(ROUND_LABEL_MAX);
    }
  }
  if (!Array.isArray(round.questions)) return null;
  if (round.questions.length > MAX_QUESTIONS_PER_ROUND) {
    return `Round ${position} holds up to ${MAX_QUESTIONS_PER_ROUND} questions.`;
  }
  for (const question of round.questions) {
    const max = isRecord(question) ? longField(question) : null;
    if (max) return tooLong(max);
  }
  return null;
}
