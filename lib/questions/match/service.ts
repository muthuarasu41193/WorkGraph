/**
 * Questions for one job description. Logic only; the database and the AI call are injected.
 *
 * - Bank matches are titles, free to list; opening one uses the normal unlock.
 * - Predicted questions are written for this person, returned to them only and never stored.
 *   For a free account each one counts toward the month's full questions.
 * - Room is held before the AI call. It is given back when the person received nothing for it,
 *   except the run itself once the model has answered, so nobody can loop paid calls.
 * - Neither the description nor the questions are saved.
 */
import { utcMonthWindow } from "@/lib/access/limits";
import type { Entitlement } from "@/lib/subscription/entitlements";
import { PREDICT_RUN, PREDICTED_QUESTION, type PredictedLedger } from "@/lib/subscription/predicted-ledger";

import { redact } from "../redact";
import { ROUND_NAMES, type QuestionSummary } from "../taxonomy";

import { matchBank, toBankQuestions } from "./match";
import { parsePredicted, PREDICT_SYSTEM, predictPrompt, type PredictedQuestion } from "./predict";
import { plainText } from "./skills";

/** Monthly and daily AI calls per person. The founder has neither. */
export const FREE_RUNS_PER_MONTH = 10;
export const PAID_RUNS_PER_MONTH = 40;
export const RUNS_PER_DAY = 10;

export type MatchedQuestion = {
  id: string;
  title: string;
  topic: string;
  round: string;
  /** Credit for an imported question. */
  source: string;
  freeToRead: boolean;
};

export type PredictedState =
  /** The bank covered the job. */
  | "not_needed"
  | "ok"
  /** A free account's month is used up. */
  | "limit"
  /** Too many AI calls this month or today. */
  | "run_limit"
  | "unavailable"
  | "failed"
  | "not_technical";

export type JobQuestions = {
  matched: MatchedQuestion[];
  skills: string[];
  predicted: PredictedQuestion[];
  predictedState: PredictedState;
  /** True when predicted questions count toward a free month. */
  countsTowardFree: boolean;
  /** Free full questions left after this, or null for a Pass. */
  freeLeft: number | null;
};

export type MatchOutcome = { state: "ok"; result: JobQuestions } | { state: "refused" };

export type MatchDeps = {
  entitlement: (userId: string) => Promise<Entitlement>;
  deviceAllowed: (userId: string) => Promise<boolean>;
  questions: () => Promise<readonly QuestionSummary[]>;
  meta: (id: string) => { skills: readonly string[] } | null;
  credit: (id: string) => { source: string; freeToRead: boolean };
  ledger: PredictedLedger;
  /** Free-month unlocks alone, read fresh. */
  unlocked: (userId: string, since: Date) => Promise<number>;
  /** False when AI is off: no key, tables missing, or the month's budget spent. */
  aiAvailable: () => Promise<boolean>;
  complete: (system: string, user: string, userId: string) => Promise<string>;
  onError: (error: unknown) => void;
  now?: () => Date;
};

type Prediction = { questions: PredictedQuestion[]; state: PredictedState; used: number };

const nothing = (state: PredictedState): Prediction => ({ questions: [], state, used: 0 });

async function predict(
  userId: string,
  description: string,
  wanted: number,
  focus: string[],
  entitlement: Entitlement,
  deps: MatchDeps,
): Promise<Prediction> {
  const now = deps.now?.() ?? new Date();
  const month = utcMonthWindow(now).since;
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const metered = entitlement.limit !== -1;
  const founder = entitlement.tier === "founder";

  let count = wanted;
  if (metered) count = Math.min(wanted, Math.max(0, entitlement.limit - entitlement.used));
  if (count === 0) return nothing("limit");
  if (!(await deps.aiAvailable())) return nothing("unavailable");

  const { ledger } = deps;
  let runIds: string[] = [];
  let questionIds: string[] = [];
  const giveBack = (ids: string[]) => ledger.release(userId, ids).catch(deps.onError);

  if (!founder) {
    const cap = metered ? FREE_RUNS_PER_MONTH : PAID_RUNS_PER_MONTH;
    const run = await ledger.reserve(userId, PREDICT_RUN, 1, cap, month);
    if (!run) return nothing("run_limit");
    runIds = run;
    // Counted after this run is in, so parallel requests cannot all pass the daily cap.
    if ((await ledger.count(userId, PREDICT_RUN, day)) > RUNS_PER_DAY) {
      await giveBack(runIds);
      return nothing("run_limit");
    }
  }
  if (metered) {
    // The month is shared with unlocked bank questions, counted after the rows are in.
    const room = async () => entitlement.limit - (await deps.unlocked(userId, month));
    const held = await ledger.reserve(userId, PREDICTED_QUESTION, count, room, month);
    if (!held) {
      await giveBack(runIds);
      return nothing("limit");
    }
    questionIds = held;
  }

  let raw: string;
  try {
    raw = await deps.complete(PREDICT_SYSTEM, predictPrompt(description, count, focus), userId);
  } catch (error) {
    deps.onError(error);
    // A 400 is the provider rejecting what the model wrote, which the text can cause.
    const rejected = (error as { status?: unknown } | null)?.status === 400;
    await giveBack(rejected ? questionIds : [...questionIds, ...runIds]);
    return nothing("failed");
  }

  const questions = parsePredicted(raw, description, count) ?? null;
  const delivered = questions?.length ?? 0;
  if (metered) await giveBack(questionIds.slice(delivered));
  if (!questions) return nothing("failed");
  if (delivered === 0) return nothing("not_technical");
  return { questions, state: "ok", used: metered ? delivered : 0 };
}

export async function questionsForJob(userId: string, jobDescription: string, deps: MatchDeps): Promise<MatchOutcome> {
  const entitlement = await deps.entitlement(userId);
  if (entitlement.reason !== "ok" && entitlement.reason !== "limit_reached") return { state: "refused" };
  if (!(await deps.deviceAllowed(userId))) return { state: "refused" };

  // Contact details in a pasted posting are not needed, so they never leave the server.
  // Very long unbroken runs are not words, and make the redaction patterns slow.
  const description = redact(plainText(jobDescription).replace(/\S{200,}/g, " ")).text;
  const bank = toBankQuestions(await deps.questions(), deps.meta);
  const found = matchBank(description, bank);

  let prediction = nothing("not_needed");
  if (found.wanted > 0) {
    try {
      prediction = await predict(userId, description, found.wanted, found.uncovered, entitlement, deps);
    } catch (error) {
      // The bank matches still show.
      deps.onError(error);
      prediction = nothing("unavailable");
    }
  }

  return {
    state: "ok",
    result: {
      matched: found.matches.map(({ question }) => ({
        id: question.id,
        title: question.title,
        topic: question.topic,
        round: ROUND_NAMES[question.round],
        ...deps.credit(question.id),
      })),
      skills: [...found.covered, ...found.uncovered],
      predicted: prediction.questions,
      predictedState: prediction.state,
      countsTowardFree: entitlement.limit !== -1,
      freeLeft: entitlement.limit === -1 ? null : Math.max(0, entitlement.limit - entitlement.used - prediction.used),
    },
  };
}
