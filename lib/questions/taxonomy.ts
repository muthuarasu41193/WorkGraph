/** Question bank vocabulary. Client-safe. The same values are checked by the database. */

export const ROUNDS = ["aptitude", "coding", "technical", "system_design", "managerial", "hr"] as const;
export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export const EXPERIENCE_LEVELS = ["fresher", "experienced", "any"] as const;
export const DRIVE_TYPES = ["campus", "off_campus", "any"] as const;
export const LABELS = ["reported", "practice"] as const;
export const STATUSES = ["draft", "published"] as const;

export type Round = (typeof ROUNDS)[number];
export type Difficulty = (typeof DIFFICULTIES)[number];
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];
export type DriveType = (typeof DRIVE_TYPES)[number];
export type QuestionLabel = (typeof LABELS)[number];
export type QuestionStatus = (typeof STATUSES)[number];

export const ROUND_NAMES: Record<Round, string> = {
  aptitude: "Aptitude",
  coding: "Coding",
  technical: "Technical",
  system_design: "System design",
  managerial: "Managerial",
  hr: "HR",
};
export const DIFFICULTY_NAMES: Record<Difficulty, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };
export const EXPERIENCE_NAMES: Record<ExperienceLevel, string> = {
  fresher: "Fresher",
  experienced: "Experienced",
  any: "Fresher or experienced",
};
export const DRIVE_NAMES: Record<DriveType, string> = {
  campus: "Campus",
  off_campus: "Off-campus",
  any: "Campus or off-campus",
};
export const LABEL_NAMES: Record<QuestionLabel, string> = { reported: "Reported", practice: "Practice" };
export const LABEL_MEANINGS: Record<QuestionLabel, string> = {
  reported: "A candidate told us they were asked this.",
  practice: "Written by WorkGraph, with AI help, to practise a skill. It is not a question the company asked.",
};

/** The public part of a question: everything except its text and checklist. */
export type QuestionSummary = {
  id: string;
  companySlug: string;
  title: string;
  role: string;
  round: Round;
  topic: string;
  difficulty: Difficulty;
  experienceLevel: ExperienceLevel;
  driveType: DriveType;
  location: string | null;
  label: QuestionLabel;
  lastReportedOn: string | null;
};

export type QuestionCompany = { slug: string; name: string; jobKeys: string[] };

export type QuestionContent = { body: string; checklist: string[] };
