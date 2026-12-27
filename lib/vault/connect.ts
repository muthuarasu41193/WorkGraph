/**
 * Connects the Interview Vault to a person's resume and tracker. Pure: the caller passes in
 * that person's own rows. Word matching only, no AI, and every suggestion carries its reason.
 * Only public guide and question fields go in or come out.
 */
import type { Application } from "@/lib/applications";
import { extractJobSkills, missingSkills } from "@/lib/job-requirements";
import { companyKey } from "@/lib/jobs-search/filters";
import { indiaToday } from "@/lib/prep-pack/countdown";
import { findQuestionCompany, packRequest, pickQuestions, type CountdownTarget } from "@/lib/prep-pack/countdown-view";
import { extractPrepPackSkills } from "@/lib/prep-pack/extract";
import { interviewRows, shortDate } from "@/lib/prep-pack/interview-prompt";
import { matchPrepPackGuides } from "@/lib/prep-pack/match-guides";
import type { PrepPackGuideCandidate, PrepPackSkill } from "@/lib/prep-pack/types";
import { gate, matchBank, usableKeys, type BankQuestion } from "@/lib/questions/match/match";
import { detectSkills, plainText } from "@/lib/questions/match/skills";
import type { QuestionCompany, QuestionSummary } from "@/lib/questions/taxonomy";

import type { TopicStrength } from "./ai-topics";
import type { PrepRow } from "./prep";

export const JOB_PREP_LIMIT = 2;
const GUIDES_PER_JOB = 2;
const QUESTIONS_PER_JOB = 3;
const CHECKLIST_LIMIT = 6;
const TOPIC_LIMIT = 4;
const TODAY_LIMIT = 3;
const DESCRIPTION_CAP = 8000;

export type Resume = { skills: string[]; text: string | null };

/** Skills written in the resume text count even when the profile list misses them. */
const resumeSkillList = (resume: Resume): string[] => [...resume.skills, ...extractJobSkills("", resume.text ?? "")];

export type PickedJob = { application: Application; why: string };

/** The jobs worth preparing for: interview stage first, then the latest saved ones. */
export function pickJobs(applications: readonly Application[], today: string, limit = JOB_PREP_LIMIT): PickedJob[] {
  const interview = interviewRows(applications, today).map(({ application }) => ({
    application,
    why: "At interview stage on your tracker",
  }));
  const saved = applications
    .filter((application) => application.status === "saved")
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))
    .map((application) => ({ application, why: "Saved on your tracker" }));
  return [...interview, ...saved].slice(0, limit);
}

export type ResumeTopic = { topic: string; skill: string; why: string; href: string };

/** Question bank topics for the skills the resume names. */
export function resumeTopics(resume: Resume, matchable: readonly BankQuestion[]): ResumeTopic[] {
  const text = [resume.skills.join(", "), resume.text ?? ""].join("\n").trim();
  if (!text) return [];
  const found = new Map<string, ResumeTopic>();
  const skills = detectSkills(text);
  const usable = usableKeys(text, skills);
  for (const { key, name } of skills.filter((skill) => usable.has(skill.key))) {
    const counts = new Map<string, number>();
    for (const question of matchable) {
      if (gate(question).includes(key)) counts.set(question.topic, (counts.get(question.topic) ?? 0) + 1);
    }
    const best = [...counts].sort((a, b) => b[1] - a[1]).find(([topic]) => !found.has(topic));
    if (!best) continue;
    const [topic] = best;
    found.set(topic, {
      topic,
      skill: name,
      why: `Your resume mentions ${name}`,
      href: `/interview-vault/questions?topic=${encodeURIComponent(topic)}&round=all`,
    });
    if (found.size >= TOPIC_LIMIT) break;
  }
  return [...found.values()];
}

/** The skill as a whole word; "Java" is not found in "JavaScript". */
function written(text: string, skill: string): boolean {
  const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, "i").test(text);
}

export type SkillCheck = {
  skill: string;
  /** Null when there is no resume to compare with. */
  onResume: boolean | null;
  why: string;
};

/** What the job and the matching guides ask for, against what the resume shows. Gaps first. */
export function skillChecklist(input: {
  jobSkills: PrepPackSkill[];
  guideSkills: string[];
  resumeSkills: string[];
  /** The whole resume: it names skills no fixed list knows. */
  resumeText?: string | null;
}): SkillCheck[] {
  const fromPosting = input.jobSkills.filter((skill) => skill.source === "job_description");
  const jobSkills = fromPosting.length ? fromPosting : input.jobSkills;
  const jobReason = fromPosting.length ? "Asked in the job posting" : "Common for this role";

  const wanted = new Map<string, { skill: string; job: boolean; guide: boolean }>();
  for (const { name } of jobSkills) wanted.set(name.toLowerCase(), { skill: name, job: true, guide: false });
  for (const raw of input.guideSkills) {
    const name = raw.trim();
    if (!name) continue;
    const key = name.toLowerCase();
    wanted.set(key, { ...(wanted.get(key) ?? { skill: name, job: false }), guide: true });
  }

  const text = input.resumeText?.trim() ?? "";
  const resumeKnown = Boolean(text) || input.resumeSkills.some((skill) => skill.trim());
  const names = [...wanted.values()].map((item) => item.skill);
  // With no listed skills to compare, every name is missing until the text says otherwise.
  const unlisted = input.resumeSkills.some((skill) => skill.trim())
    ? missingSkills(names, input.resumeSkills, names.length)
    : names;
  const missing = new Set(
    (resumeKnown ? unlisted.filter((name) => !written(text, name)) : []).map((name) => name.toLowerCase()),
  );

  return [...wanted.values()]
    .map(({ skill, job, guide }) => ({
      skill,
      onResume: resumeKnown ? !missing.has(skill.toLowerCase()) : null,
      why: !job ? "Listed in a matching guide" : guide ? `${jobReason} and listed in a matching guide` : jobReason,
    }))
    .sort((a, b) => Number(a.onResume === true) - Number(b.onResume === true))
    .slice(0, CHECKLIST_LIMIT);
}

export type JobPrepGuide = { id: string; company: string; role: string; href: string; why: string };
export type JobPrepQuestion = { id: string; title: string; href: string; why: string };

export type JobPrepView = {
  applicationId: string;
  title: string;
  company: string;
  why: string;
  guides: JobPrepGuide[];
  questions: JobPrepQuestion[];
  checklist: SkillCheck[];
};

export type JobPrepBank = {
  companies: QuestionCompany[];
  /** Every published question, for the company's own ones. */
  questions: QuestionSummary[];
  /** Those tagged with skills, which can be matched to any job. */
  matchable: BankQuestion[];
};

function jobQuestions(target: CountdownTarget, bank: JobPrepBank): JobPrepQuestion[] {
  const company = findQuestionCompany(bank.companies, target.company);
  const own = company
    ? pickQuestions(bank.questions, company.slug, target.title).map((question) => ({
        id: question.id,
        title: question.title,
        href: question.href,
        why: `On our ${company.name} page (${question.label})`,
      }))
    : [];

  const description = `${target.title}\n${plainText(target.description.slice(0, DESCRIPTION_CAP))}`;
  const names = new Map(detectSkills(description).map((skill) => [skill.key, skill.name]));
  const matched = matchBank(description, bank.matchable, QUESTIONS_PER_JOB).matches.map(({ question, skill }) => ({
    id: question.id,
    title: question.title,
    href: `/interview-vault/questions/${question.id}`,
    why: `The job mentions ${names.get(skill) ?? skill}`,
  }));

  const ownIds = new Set(own.map((question) => question.id));
  return [...own, ...matched.filter((question) => !ownIds.has(question.id))].slice(0, QUESTIONS_PER_JOB);
}

export function buildJobPrep(input: {
  application: Application;
  why: string;
  target: CountdownTarget;
  guides: PrepPackGuideCandidate[];
  bank: JobPrepBank;
  resume: Resume;
}): JobPrepView {
  const { application, target } = input;
  const { skills, role } = extractPrepPackSkills(packRequest(target));
  const employer = companyKey(target.company);
  const same = input.guides.filter((guide) => employer && companyKey(guide.company) === employer);
  const sameIds = new Set(same.map((guide) => guide.id));
  const similar = matchPrepPackGuides({ guides: input.guides, skills, role }).filter((match) => !sameIds.has(match.id));
  const guides = [
    ...same.map((guide) => ({ ...guide, why: "Same company" })),
    ...similar.map((guide) => ({ ...guide, why: guide.why.join(". ") })),
  ].slice(0, GUIDES_PER_JOB);

  return {
    applicationId: application.id,
    title: target.title,
    company: target.company,
    why: input.why,
    guides: guides.map(({ id, company, role: guideRole, why }) => ({
      id,
      company,
      role: guideRole,
      href: `/interview-vault/${id}`,
      why,
    })),
    questions: jobQuestions(target, input.bank),
    checklist: skillChecklist({
      jobSkills: skills,
      guideSkills: guides.flatMap((guide) => guide.skills),
      resumeSkills: resumeSkillList(input.resume),
      resumeText: input.resume.text,
    }),
  };
}

export type TodayTask = { key: string; text: string; why: string; href: string };

export type TodayBlock = {
  tasks: TodayTask[];
  /** Questions marked, saved or noted today, and answers checked today. */
  marked: number;
  answered: number;
};

/** A few things to do today, each from something this person did or has on their tracker. */
export function todayBlock(input: {
  now: Date;
  applications: readonly Application[];
  rows: readonly PrepRow[];
  strengths: readonly TopicStrength[];
  topics: readonly ResumeTopic[];
  answeredAt: readonly string[];
}): TodayBlock {
  const today = indiaToday(input.now);
  const isToday = (at: string) => indiaToday(new Date(at)) === today;
  const tasks: TodayTask[] = [];

  const interview = interviewRows(input.applications, today)[0];
  if (interview) {
    const { application, date } = interview;
    tasks.push({
      key: "interview",
      text: `Prepare for ${application.role} at ${application.company}`,
      why: `At interview stage on your tracker${date ? `. Next step ${shortDate(date)}` : ""}`,
      href: `/prep-pack/countdown?application=${encodeURIComponent(application.id)}`,
    });
  }

  const toRevise = input.rows
    .filter((row) => row.status === "revise" && row.entry && !row.entry.locked && row.entry.title)
    .sort((a, b) => Date.parse(a.updatedAt) - Date.parse(b.updatedAt));
  const oldest = toRevise[0]?.entry;
  if (oldest) {
    const more = toRevise.length - 1;
    tasks.push({
      key: "revise",
      text: `Practise again: ${oldest.title}`,
      why: `You marked it to revise${more ? `, with ${more} more` : ""}`,
      href: oldest.href,
    });
  }

  const weak = input.strengths.find((topic) => topic.rating === "Needs practice");
  if (weak) {
    tasks.push({
      key: "weak",
      text: `Practise ${weak.topic}`,
      why: `You covered ${weak.covered} of ${weak.points} points in your recent answers`,
      href: `/interview-vault/mock?topic=${encodeURIComponent(weak.topic)}`,
    });
  }

  const fresh = input.topics[0];
  if (fresh && tasks.length < TODAY_LIMIT) {
    tasks.push({ key: "resume", text: `Try a ${fresh.topic} question`, why: fresh.why, href: fresh.href });
  }

  return {
    tasks: tasks.slice(0, TODAY_LIMIT),
    marked: input.rows.filter((row) => (row.status || row.bookmarked || row.note) && isToday(row.updatedAt)).length,
    answered: input.answeredAt.filter(isToday).length,
  };
}
