/**
 * The repositories questions are imported from, and the credit each one is owed. Client-safe.
 * A new source needs a licence that allows commercial use and adaptation; no licence means no.
 * Read the source's LICENSE again before every import.
 */

/** The holding "company" the imported rows sit under. It is not an employer and has no company page. */
export const OPEN_BANK = { slug: "open-source-practice", name: "General practice" } as const;

export type LicenceId = "CC BY 4.0" | "MIT" | "Unlicense" | "Apache-2.0";

export const LICENCE_URLS: Record<LicenceId, string> = {
  "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/",
  MIT: "https://opensource.org/license/mit",
  Unlicense: "https://unlicense.org/",
  "Apache-2.0": "https://www.apache.org/licenses/LICENSE-2.0",
};

export type OpenSource = {
  name: string;
  repo: string;
  author: string;
  licence: LicenceId;
  /** File holding the licence text, relative to the repository root. */
  licenceFile: string;
  /** Copyright line the licence asks us to keep, when the licence file does not carry it. */
  notice?: string;
};

export const OPEN_SOURCES = {
  "system-design-primer": {
    name: "The System Design Primer",
    repo: "donnemartin/system-design-primer",
    author: "Donne Martin",
    licence: "CC BY 4.0",
    licenceFile: "LICENSE.txt",
  },
  "problem-specifications": {
    name: "Exercism problem specifications",
    repo: "exercism/problem-specifications",
    author: "Exercism",
    licence: "MIT",
    licenceFile: "LICENSE",
  },
  "tech-interview-handbook": {
    name: "Tech Interview Handbook",
    repo: "yangshun/tech-interview-handbook",
    author: "Yangshun Tay",
    licence: "MIT",
    licenceFile: "LICENSE",
  },
  "front-end-interview-questions": {
    name: "Front-end Developer Interview Questions",
    repo: "h5bp/Front-end-Developer-Interview-Questions",
    author: "h5bp contributors",
    licence: "MIT",
    licenceFile: "LICENSE.md",
  },
  "reactjs-interview-questions": {
    name: "ReactJS Interview Questions",
    repo: "sudheerj/reactjs-interview-questions",
    author: "Sudheer Jonna",
    licence: "MIT",
    licenceFile: "LICENSE",
  },
  "javascript-questions": {
    name: "JavaScript Questions",
    repo: "lydiahallie/javascript-questions",
    author: "Lydia Hallie",
    licence: "MIT",
    licenceFile: "LICENSE",
  },
  "linux-sysadmin-interview-questions": {
    name: "Linux Sysadmin Interview Questions",
    repo: "chassing/linux-sysadmin-interview-questions",
    author: "chassing and contributors",
    licence: "Unlicense",
    licenceFile: "LICENSE",
  },
  "data-science-interviews": {
    name: "Data Science Interviews",
    repo: "alexeygrigorev/data-science-interviews",
    author: "Alexey Grigorev and contributors",
    licence: "CC BY 4.0",
    licenceFile: "LICENSE",
  },
  "android-interview-questions": {
    name: "Android Interview Questions",
    repo: "amitshekhariitbhu/android-interview-questions",
    author: "Amit Shekhar",
    licence: "Apache-2.0",
    licenceFile: "LICENSE",
    notice: "Copyright (C) Amit Shekhar. Licensed under the Apache License, Version 2.0.",
  },
  "ml-interview-questions": {
    name: "Machine Learning Interview Questions",
    repo: "amitshekhariitbhu/machine-learning-interview-questions",
    author: "Amit Shekhar",
    licence: "Apache-2.0",
    licenceFile: "LICENSE",
    notice: "Copyright (C) Amit Shekhar. Licensed under the Apache License, Version 2.0.",
  },
} as const satisfies Record<string, OpenSource>;

/**
 * Imported questions anyone may read, without an account or an unlock. CC BY forbids adding
 * restrictions on reuse, so those are never behind the free limit. A question its source gives
 * no answer to has nothing more to unlock.
 */
export function isFreeToRead(question: { source: SourceId; answered: boolean }): boolean {
  return !question.answered || (isImportedSource(question.source) && OPEN_SOURCES[question.source].licence.startsWith("CC BY"));
}

/** True for an imported row, even one a later bundle no longer lists. */
export const isOpenBank = (question: { companySlug: string }) => question.companySlug === OPEN_BANK.slug;

export type OpenSourceId = keyof typeof OPEN_SOURCES;

/** Questions WorkGraph wrote (lib/questions/open-source/practice). Not from any project or company. */
export const WORKGRAPH_PRACTICE = "workgraph";
export type SourceId = OpenSourceId | typeof WORKGRAPH_PRACTICE;

export const isImportedSource = (source: SourceId): source is OpenSourceId => source !== WORKGRAPH_PRACTICE;

/** Sources whose questions are relevant only when the job names one of their tagged skills. */
export const GATED_BY_SKILL: ReadonlySet<string> = new Set<SourceId>([
  WORKGRAPH_PRACTICE,
  "data-science-interviews",
  "android-interview-questions",
  "ml-interview-questions",
]);

/** The short credit shown beside a question. */
export function sourceLabel(source: SourceId): string {
  if (!isImportedSource(source)) return "WorkGraph practice";
  return `${OPEN_SOURCES[source].name} (${OPEN_SOURCES[source].licence})`;
}

export function repoUrl(id: OpenSourceId): string {
  return `https://github.com/${OPEN_SOURCES[id].repo}`;
}
