import type { Difficulty, Round } from "../taxonomy";

import type { OpenSourceId } from "./sources";

/** One question as a parser read it, before quality checks. */
export type RawQuestion = {
  source: OpenSourceId;
  title: string;
  /** Plain text. Code stays inside ``` fences. */
  body: string;
  checklist?: string[];
  role: string;
  round: Extract<Round, "coding" | "technical" | "system_design">;
  topic: string;
  difficulty: Difficulty;
  /** Lower-case skill names, for matching a job description. */
  skills: string[];
  sourceUrl: string;
  /** False when there is only the question itself: it is shown without using a free unlock. */
  answered: boolean;
};

/** The public facts about an imported question. Its text is kept apart. */
export type OpenQuestionMeta = Omit<RawQuestion, "body" | "checklist"> & { id: string };

export type OpenQuestionContent = { body: string; checklist: string[] };
