/**
 * Puts one Countdown together from a job, a resume and the question bank.
 * Pure: the page passes in what it read. Question text is never read here, only public titles.
 */
import { extractJobSkills } from "@/lib/job-requirements";
import { companyKey } from "@/lib/jobs-search/filters";
import { LABEL_NAMES, ROUND_NAMES, type QuestionCompany, type QuestionSummary } from "@/lib/questions/taxonomy";

import {
  buildCountdown,
  resumeGaps,
  type Countdown,
  type CountdownQuestion,
} from "./countdown";
import { inferPrepRoleFromText } from "./roles";
import type { PrepPackGuideMatch, PrepPackResult } from "./types";

export const COUNTDOWN_QUESTION_LIMIT = 12;
const DESCRIPTION_CAP = 12_000;

export type CountdownTarget = { title: string; company: string; description: string };

/** The bank's company for this employer, matched on its name or its job keys. */
export function findQuestionCompany(companies: QuestionCompany[], employer: string): QuestionCompany | null {
  const key = companyKey(employer);
  if (!key) return null;
  return companies.find((c) => companyKey(c.name) === key || c.jobKeys.includes(key)) ?? null;
}

/** This company's questions: reported before practice, this role before others. */
export function pickQuestions(questions: QuestionSummary[], companySlug: string, roleTitle: string): CountdownQuestion[] {
  const roleId = inferPrepRoleFromText(roleTitle)?.id;
  const rank = (q: QuestionSummary) =>
    (q.label === "reported" ? 0 : 2) + (roleId && inferPrepRoleFromText(q.role)?.id === roleId ? 0 : 1);
  return questions
    .filter((q) => q.companySlug === companySlug)
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, COUNTDOWN_QUESTION_LIMIT)
    .map((q) => ({
      id: q.id,
      title: q.title,
      round: ROUND_NAMES[q.round],
      label: LABEL_NAMES[q.label],
      href: `/interview-vault/questions/${q.id}`,
    }));
}

/** The prep pack input for a job: its posting, and the role its title names. */
export function packRequest(target: CountdownTarget): { jobDescription?: string; roleId?: string } {
  const description = target.description.slice(0, DESCRIPTION_CAP).trim();
  return {
    jobDescription: description || undefined,
    roleId: inferPrepRoleFromText(target.title)?.id,
  };
}

export type CountdownView = {
  plan: Countdown;
  gaps: string[];
  covered: string[];
  resumeKnown: boolean;
  questionCount: number;
  questionCompany: QuestionCompany | null;
  guides: PrepPackGuideMatch[];
};

export function buildCountdownView(input: {
  today: string;
  interviewDate: string;
  target: CountdownTarget;
  pack: PrepPackResult;
  resume: { skills: string[]; text: string | null };
  bank: { companies: QuestionCompany[]; questions: QuestionSummary[] };
}): CountdownView {
  const { target, pack, resume, bank } = input;
  // Skills written in the resume count even when the profile list misses them.
  const resumeSkills = [...resume.skills, ...extractJobSkills("", resume.text ?? "")];
  const { gaps, covered, resumeKnown } = resumeGaps({ skills: pack.skills, resumeSkills });
  const company = findQuestionCompany(bank.companies, target.company);
  const questions = company ? pickQuestions(bank.questions, company.slug, target.title) : [];

  return {
    plan: buildCountdown({
      today: input.today,
      interviewDate: input.interviewDate,
      gaps,
      // Without a resume these are simply the skills to revise.
      covered,
      resumeKnown,
      rounds: pack.checklist,
      questions,
    }),
    gaps,
    covered,
    resumeKnown,
    questionCount: questions.length,
    questionCompany: company,
    guides: pack.guides,
  };
}
