/**
 * The repositories questions are imported from, and the credit each one is owed. Client-safe.
 * A new source needs a licence that allows commercial use and adaptation; no licence means no.
 * Read the source's LICENSE again before every import.
 */

/** The holding "company" the imported rows sit under. It is not an employer and has no company page. */
export const OPEN_BANK = { slug: "open-source-practice", name: "General practice" } as const;

export type LicenceId = "CC BY 4.0" | "MIT" | "Unlicense";

export const LICENCE_URLS: Record<LicenceId, string> = {
  "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/",
  MIT: "https://opensource.org/license/mit",
  Unlicense: "https://unlicense.org/",
};

export type OpenSource = {
  name: string;
  repo: string;
  author: string;
  licence: LicenceId;
  /** File holding the licence text, relative to the repository root. */
  licenceFile: string;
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
} as const satisfies Record<string, OpenSource>;

/**
 * Imported questions anyone may read, without an account or an unlock. CC BY forbids adding
 * restrictions on reuse, so those are never behind the free limit. A question its source gives
 * no answer to has nothing more to unlock.
 */
export function isFreeToRead(question: { source: OpenSourceId; answered: boolean }): boolean {
  return !question.answered || OPEN_SOURCES[question.source].licence.startsWith("CC BY");
}

/** True for an imported row, even one a later bundle no longer lists. */
export const isOpenBank = (question: { companySlug: string }) => question.companySlug === OPEN_BANK.slug;

export type OpenSourceId = keyof typeof OPEN_SOURCES;

export function repoUrl(id: OpenSourceId): string {
  return `https://github.com/${OPEN_SOURCES[id].repo}`;
}
