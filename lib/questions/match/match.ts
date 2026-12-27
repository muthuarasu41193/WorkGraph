/**
 * Picks bank questions for a job description. Pure: no database, no AI.
 *
 * Each question has a gate: the skill the job must name before the question is relevant
 * (a React question needs React, not just JavaScript). Broad sets (coding exercises, system
 * design) need a software job, so a "cooling system design" never brings up "Design Mint.com".
 */
import { GATED_BY_SKILL, WORKGRAPH_PRACTICE } from "../open-source/sources";
import type { QuestionSummary } from "../taxonomy";

import { detectSkills, plainText, type JdSkill } from "./skills";

export const BANK_MATCH_LIMIT = 10;
/** Fewer good matches than this and the gap is filled with predicted questions. */
export const WANTED_QUESTIONS = 5;
const JOB_CHARS = 8000;
const HEADLINE_CHARS = 160;

export type BankQuestion = QuestionSummary & { skills: readonly string[]; source?: string };

export type BankMatch = { question: BankQuestion; skill: string; specific: boolean };

export type MatchResult = {
  matches: BankMatch[];
  /** Skills the job names that the returned questions cover, and those they do not. */
  covered: string[];
  uncovered: string[];
  /** How many predicted questions would fill the gap. */
  wanted: number;
  /** False when the job's main technology has no question here. */
  onTopic: boolean;
};

const SOFTWARE_SIGNAL =
  /(?<![A-Za-z])(?:software (?:engineer|developer|development|architect)(?:ing)?|(?:back[\s-]?end|front[\s-]?end|full[\s-]?stack) (?:engineer|developer|development)|sde|web developer|programmer|coding)(?![A-Za-z])/i;

/** Languages and web skills. Their presence also means this is a software job. */
const SOFTWARE_KEYS = new Set(["javascript", "typescript", "react", "java", "python", "go", "cpp", "csharp", "kotlin", "ruby", "php", "rust", "swift"]);

/** Broad sets: useful, but not about the job's own technology. */
const BROAD = new Set(["system design", "data structures", "algorithms"]);

/** Ideas most interviews start with. Used only to order questions the job's own words do not separate. */
const CORE_IDEAS =
  /\b(hooks?|state|props|virtual dom|components?|lifecycle|context|closures?|promises?|async|prototype|event|selectors?|flexbox|box model|specificity|permissions?|process(?:es)?|file ?system|tcp|dns|join|index)\b/i;

/** A posting for one of these is not a technical job, whatever tools it mentions. */
const NON_TECHNICAL_TITLE =
  /^(?![^\n]{0,120}(?:engineer|developer|architect|technical))[^\n]{0,120}\b(sales|marketing|recruit\w*|talent acquisition|human resources|account (?:executive|manager)|business development|content writer)\b/i;

/** The skills of which the job must name at least one. Empty means the question is never matched. */
export function gate(q: BankQuestion): string[] {
  if (q.source && GATED_BY_SKILL.has(q.source)) return [...q.skills];
  const has = (skill: string) => q.skills.includes(skill);
  // "How is Relay different from Redux?" sits under React but needs Redux.
  if (q.topic === "React" && /redux/i.test(q.title)) return ["redux"];
  switch (q.topic) {
    case "Redux":
      return ["redux"];
    case "React Native":
      return ["react native"];
    case "JavaScript":
      return ["javascript"];
    case "CSS":
      return ["css"];
    case "HTML":
      return ["html"];
    case "Web networking":
      return ["http", "networking"];
    case "Web performance":
      return ["web performance"];
    case "Testing":
      return ["testing"];
    case "Linux":
    case "Linux command line":
      return has("shell scripting") ? ["linux", "shell scripting"] : ["linux"];
    case "Networking":
      return ["networking", "linux"];
    case "MySQL":
      // Most of these only make sense on MySQL itself ("How do you create a user?").
      return /\bjoin\b/i.test(q.title) ? ["sql", "mysql"] : ["mysql"];
    case "DevOps":
      return ["devops", "linux"];
    case "System design":
    case "Object-oriented design":
      return ["system design"];
    case "Data structures and algorithms":
      return ["algorithms", "data structures"];
    case "Coding exercises":
      return ["algorithms", "data structures"];
    default:
      return q.skills.includes("react") ? ["react"] : [];
  }
}

const STOP = new Set(
  "a an and are as be between by can coding design difference do does example explain for from how implement in interviews into is it know of on or should the their this to use used using what when where which why with would you your react javascript linux about have has will work team experience".split(" "),
);

function words(text: string): string[] {
  return text.toLowerCase().split(/[^a-z0-9+#]+/).filter((w) => w.length > 2 && !STOP.has(w));
}

/** Title words the job also uses push a question up: "hooks", "websockets", "permissions". */
function score(q: BankQuestion, jdWords: ReadonlySet<string>): number {
  let points = words(q.title).filter((w) => jdWords.has(w)).length * 3;
  // Puzzle titles say nothing about what they test.
  if (/JavaScript puzzle/i.test(q.title)) points -= 2;
  if (CORE_IDEAS.test(q.title)) points += 2;
  if (q.difficulty === "medium") points += 1;
  // Ours come with answer points; many listed questions do not.
  if (q.source === WORKGRAPH_PRACTICE) points += 3;
  return points;
}

export function toBankQuestions(
  questions: readonly QuestionSummary[],
  meta: (id: string) => { skills: readonly string[]; source?: string } | null,
): BankQuestion[] {
  return questions.flatMap((question) => {
    const found = meta(question.id);
    return found ? [{ ...question, skills: found.skills, source: found.source }] : [];
  });
}

/** Detected skills the bank may be matched on: words that mean something else in this text are dropped. */
export function usableKeys(text: string, skills: readonly JdSkill[]): Set<string> {
  const keys = new Set(skills.map((s) => s.key));
  const software = SOFTWARE_SIGNAL.test(text) || skills.some((s) => SOFTWARE_KEYS.has(s.key));
  // "Testing" alone is a QA, hardware or lab word; the bank's testing questions are about web code.
  if (!keys.has("javascript") && !keys.has("react")) keys.delete("testing");
  if (!software) for (const key of BROAD) keys.delete(key);
  // In a mechanical or fabrication job, "AWS" is the welding society and "flutter" is vibration.
  if (!software && /\bweld/i.test(text)) keys.delete("aws");
  if (!software && keys.has("mechanical")) {
    keys.delete("flutter");
    keys.delete("airflow");
  }
  return keys;
}

export function matchBank(description: string, bank: readonly BankQuestion[], limit = BANK_MATCH_LIMIT): MatchResult {
  const skills = NON_TECHNICAL_TITLE.test(description.trim()) ? [] : detectSkills(description);
  const keys = usableKeys(description, skills);

  const jdWords = new Set(words(description));
  const groups = new Map<string, { question: BankQuestion; points: number }[]>();
  for (const question of bank) {
    const skill = gate(question).find((key) => keys.has(key));
    if (!skill) continue;
    const group = groups.get(skill) ?? [];
    group.push({ question, points: score(question, jdWords) });
    groups.set(skill, group);
  }
  for (const group of groups.values()) {
    group.sort((a, b) => b.points - a.points || a.question.title.localeCompare(b.question.title));
  }

  // One from each skill in turn, the job's own technologies first.
  const order = skills.map((s) => s.key).filter((key) => groups.has(key));
  const ranked = [...order.filter((k) => !BROAD.has(k)), ...order.filter((k) => BROAD.has(k))];
  const matches: BankMatch[] = [];
  let added = true;
  for (let round = 0; added && matches.length < limit; round += 1) {
    added = false;
    for (const skill of ranked) {
      const next = groups.get(skill)?.[round];
      if (!next || matches.length >= limit) continue;
      matches.push({ question: next.question, skill, specific: !BROAD.has(skill) });
      added = true;
    }
  }

  return { matches, ...coverage(description, skills, keys, matches) };
}

export const COMPANY_MATCH_LIMIT = 5;

/** Bank questions for what a company's open postings ask for. Public and free of AI. */
export function matchOpenJobs(
  jobs: readonly { title: string; description: string }[],
  bank: readonly BankQuestion[],
): BankQuestion[] {
  // A posting whose main technology the bank lacks adds nothing: side skills would mislead.
  const lists = jobs
    .map((job) => matchBank(`${job.title}\n${plainText(job.description.slice(0, JOB_CHARS))}`, bank, COMPANY_MATCH_LIMIT))
    .filter((result) => result.onTopic)
    .map((result) => result.matches.map((match) => match.question));
  const found = new Map<string, BankQuestion>();
  for (let round = 0; round < COMPANY_MATCH_LIMIT && found.size < COMPANY_MATCH_LIMIT; round += 1) {
    for (const list of lists) {
      const next = list[round];
      if (next && found.size < COMPANY_MATCH_LIMIT) found.set(next.id, next);
    }
  }
  return [...found.values()];
}

/**
 * What the job is mainly about: named in its first line, among the first two technologies it
 * names, or named three times or more. Broad sets are not technologies.
 */
function primarySkills(description: string, skills: JdSkill[]): JdSkill[] {
  const firstLine = description.trim().split("\n", 1)[0] ?? "";
  const headline = new Set(detectSkills(firstLine.slice(0, HEADLINE_CHARS)).map((s) => s.key));
  const specific = skills.filter((s) => !BROAD.has(s.key));
  const opening = new Set([...specific].sort((a, b) => a.at - b.at).slice(0, 2).map((s) => s.key));
  return specific.filter((s) => headline.has(s.key) || opening.has(s.key) || s.mentions >= 3);
}

function coverage(description: string, skills: JdSkill[], keys: ReadonlySet<string>, matches: BankMatch[]) {
  // Only a question's own subject covers a skill: a Linux question tagged "python" is not Python.
  const tagged = new Set(
    matches.flatMap((m) => [...gate(m.question), ...(m.question.topic === "MySQL" ? ["sql"] : [])]),
  );
  const covered = skills.filter((s) => keys.has(s.key) && tagged.has(s.key));
  // Broad sets are never a gap, and words that were dropped ("testing" in a lab job) are not either.
  const uncovered = skills.filter((s) => !tagged.has(s.key) && !BROAD.has(s.key) && keys.has(s.key));
  const specificCovered = covered.filter((s) => !BROAD.has(s.key));
  const main = new Set(primarySkills(description, skills).map((s) => s.key));
  const missingMain = uncovered.filter((s) => main.has(s.key));
  // Side skills do not make up for the job's own technology, nor for most of its skills.
  const onTopic = missingMain.length === 0 && !(uncovered.length > 0 && uncovered.length >= specificCovered.length);
  const good = onTopic ? matches.length : 0;
  return {
    covered: covered.map((s) => s.name),
    // The main technologies first: predicted questions are asked for them first.
    uncovered: [...missingMain, ...uncovered.filter((s) => !main.has(s.key))].map((s) => s.name),
    wanted: Math.max(0, WANTED_QUESTIONS - good),
    onTopic,
  };
}
