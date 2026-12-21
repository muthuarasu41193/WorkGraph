/**
 * Interview Countdown: a day-by-day plan up to the interview date.
 * Pure and client-safe. Nothing here is stored or sent to an AI provider.
 */
import type { Application } from "@/lib/applications";
import { addDaysDateOnly, DEFAULT_FOLLOWUP_NEXT_STEP, parseDateOnlyUtc } from "@/lib/applications-followup";
import { missingSkills } from "@/lib/job-requirements";

import type { PrepPackChecklistItem, PrepPackSkill } from "./types";

export const MAX_PLAN_DAYS = 14;
export const MAX_TASKS_PER_DAY = 4;
export const MAX_DAYS_AHEAD = 180;
export const ASSUMED_DAYS_AHEAD = 7;
const MAX_GAPS = 8;
const MAX_STRENGTHS = 4;
const DAY_MS = 86_400_000;

export type DateSource = "chosen" | "tracker" | "follow_up" | "assumed";

export type CountdownQuestion = { id: string; title: string; round: string; label: string; href: string };

export type CountdownInput = {
  today: string;
  interviewDate: string;
  gaps: string[];
  covered: string[];
  /** False when there is no resume to compare with, so nothing is claimed about their experience. */
  resumeKnown: boolean;
  rounds: PrepPackChecklistItem[];
  questions: CountdownQuestion[];
};

export type CountdownTask = {
  id: string;
  kind: "gap" | "question" | "strength" | "round" | "review";
  text: string;
  href?: string;
  /** "Practice" or "Reported" on a question from the bank. */
  tag?: string;
};

export type CountdownDay = { date: string; daysToGo: number; tasks: CountdownTask[] };

export type Countdown = { interviewDate: string; daysLeft: number; days: CountdownDay[] };

/** Today in India, where the people using this are. */
export function indiaToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

function daysBetween(from: string, to: string): number {
  return Math.round((parseDateOnlyUtc(to).getTime() - parseDateOnlyUtc(from).getTime()) / DAY_MS);
}

/** A real date from today to six months out. */
export function isPlannableDate(value: unknown, today: string): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  // Date rolls 31 February over to March; the round trip catches that.
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) return false;
  const ahead = daysBetween(today, value);
  return ahead >= 0 && ahead <= MAX_DAYS_AHEAD;
}

/** Which date to plan for, and where it came from, so the page can say so. */
export function resolveInterviewDate(input: {
  today: string;
  requested?: string | null;
  row?: Pick<Application, "status" | "next_step" | "next_step_date"> | null;
}): { date: string; source: DateSource } {
  const { today, requested, row } = input;
  if (isPlannableDate(requested, today)) return { date: requested, source: "chosen" };
  const stored = row?.next_step_date;
  if (row && isPlannableDate(stored, today)) {
    // The tracker fills this in by itself a week after applying; that is not an interview date.
    const automatic = row.status !== "interview" && row.next_step === DEFAULT_FOLLOWUP_NEXT_STEP;
    return { date: stored, source: automatic ? "follow_up" : "tracker" };
  }
  return { date: addDaysDateOnly(today, ASSUMED_DAYS_AHEAD), source: "assumed" };
}

/** Skills the job asks for, split by whether the resume shows them. */
export function resumeGaps(input: { skills: PrepPackSkill[]; resumeSkills: string[] }) {
  const fromPosting = input.skills.filter((skill) => skill.source === "job_description");
  const wanted = (fromPosting.length > 0 ? fromPosting : input.skills).map((skill) => skill.name);
  const resumeKnown = input.resumeSkills.some((skill) => skill.trim());
  // Without a resume nothing can honestly be called a gap.
  const gaps = resumeKnown ? missingSkills(wanted, input.resumeSkills, MAX_GAPS) : [];
  const missing = new Set(gaps.map((name) => name.toLowerCase()));
  return { resumeKnown, gaps, covered: wanted.filter((name) => !missing.has(name.toLowerCase())) };
}

/** Today up to the day before the interview, thinned evenly when the wait is long. */
export function studyDates(today: string, interviewDate: string): string[] {
  const span = Math.max(1, daysBetween(today, interviewDate));
  const count = Math.min(span, MAX_PLAN_DAYS);
  return Array.from({ length: count }, (_, i) =>
    addDaysDateOnly(today, count === 1 ? 0 : Math.round((i * (span - 1)) / (count - 1))),
  );
}

/** Most useful first: gaps and questions in turn, then what the resume shows, then rounds. */
function workQueue(input: CountdownInput): CountdownTask[] {
  const gaps = input.gaps.slice(0, MAX_GAPS).map((skill, i): CountdownTask => ({
    id: `gap-${i}`,
    kind: "gap",
    text: `Learn the basics of ${skill}. The job asks for it and your resume does not show it.`,
  }));
  const questions = input.questions.map((q): CountdownTask => ({
    id: `question-${q.id}`,
    kind: "question",
    text: `Answer out loud: ${q.title} (${q.round})`,
    href: q.href,
    tag: q.label,
  }));
  const strengths = input.covered.slice(0, MAX_STRENGTHS).map((skill, i): CountdownTask => ({
    id: `strength-${i}`,
    kind: "strength",
    text: input.resumeKnown
      ? `Prepare one real example of your work with ${skill}.`
      : `Revise ${skill} and practise explaining one example of it.`,
  }));
  // One task a round. The checklist repeats an example prompt under each, and its "General"
  // lines are already covered by the strengths and the review day.
  const seen = new Set(["General"]);
  const rounds = input.rounds
    .filter((item) => !seen.has(item.round) && Boolean(seen.add(item.round)))
    .map((item, i): CountdownTask => ({ id: `round-${i}`, kind: "round", text: item.text }));

  // Alternate gaps and questions so no day is only reading.
  const mixed: CountdownTask[] = [];
  for (let i = 0; i < Math.max(gaps.length, questions.length); i += 1) {
    if (gaps[i]) mixed.push(gaps[i]);
    if (questions[i]) mixed.push(questions[i]);
  }
  return [...mixed, ...strengths, ...rounds];
}

const INTERVIEW_DAY_TASK: CountdownTask = {
  id: "review-today",
  kind: "review",
  text: "Read your notes once, check the time and link, and do not start anything new.",
};

const REVIEW_TASKS: CountdownTask[] = [
  { id: "review-notes", kind: "review", text: "Read your notes and say your two strongest examples out loud." },
  { id: "review-ask", kind: "review", text: "Write three questions to ask the interviewer." },
  { id: "review-logistics", kind: "review", text: "Check the time, link or address, ID and internet, then stop early." },
];

/** Share the queue over the slots, never more than a day can hold. Spare days repeat out loud. */
function spread(queue: CountdownTask[], slots: number): CountdownTask[][] {
  let next = 0;
  return Array.from({ length: slots }, (_, i) => {
    const size = Math.min(MAX_TASKS_PER_DAY, Math.ceil((queue.length - next) / (slots - i)));
    const tasks = queue.slice(next, next + size);
    next += tasks.length;
    if (tasks.length > 0) return tasks;
    return [{ id: `revisit-${i}`, kind: "review", text: "Redo the hardest item from earlier days, out loud and timed." }];
  });
}

export function buildCountdown(input: CountdownInput): Countdown {
  const dates = studyDates(input.today, input.interviewDate);
  const queue = workQueue(input);
  const lastTask = input.interviewDate === input.today ? INTERVIEW_DAY_TASK : REVIEW_TASKS[2];
  const perDay =
    dates.length === 1
      ? [[...queue.slice(0, MAX_TASKS_PER_DAY - 1), lastTask]]
      : [...spread(queue, dates.length - 1), REVIEW_TASKS];

  return {
    interviewDate: input.interviewDate,
    daysLeft: daysBetween(input.today, input.interviewDate),
    days: dates.map((date, i) => ({ date, daysToGo: daysBetween(date, input.interviewDate), tasks: perDay[i] })),
  };
}
