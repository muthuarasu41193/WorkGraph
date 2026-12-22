/** One parser per source. Each takes file contents and returns questions; no network, no disk. */
import { extractJobSkills } from "@/lib/job-requirements";

import { repoUrl, type OpenSourceId } from "./sources";
import { cleanMarkdown, cleanTitle, clipBody, dedent, githubSlug } from "./text";
import type { RawQuestion } from "./types";

/** Base tags plus the skills the title names. Titles only: prose words like "container" mislead. */
export function skillTags(title: string, base: readonly string[]): string[] {
  return [...new Set([...base, ...extractJobSkills(title, "")])].map((skill) => skill.toLowerCase()).slice(0, 10);
}

function blobUrl(source: OpenSourceId, path: string, anchor = ""): string {
  return `${repoUrl(source)}/blob/HEAD/${path}${anchor ? `#${anchor}` : ""}`;
}

/** Splits markdown into the parts that start with a matching heading line. */
function sections(markdown: string, heading: RegExp): { match: RegExpExecArray; text: string }[] {
  const out: { match: RegExpExecArray; lines: string[] }[] = [];
  let fenced = false;
  for (const line of markdown.replace(/\r\n?/g, "\n").split("\n")) {
    // Only a bare fence closes one. A numbered question heading is never code, so it also ends a
    // fence the source forgot to close.
    const fence = /^\s*(?:```|~~~)\s*(.*)$/.exec(line);
    if (fence) fenced = !fenced || fence[1] !== "";
    if (/^\s*\d+\.\s+### /.test(line)) fenced = false;
    const match = fenced ? null : heading.exec(line);
    if (match) out.push({ match, lines: [] });
    else out.at(-1)?.lines.push(line);
  }
  return out.map((part) => ({ match: part.match, text: part.lines.join("\n") }));
}

// ---------------------------------------------------------------- React
const REACT_TOPICS: Record<string, { topic: string; role?: string; skills: string[] }> = {
  "Core React": { topic: "React", skills: [] },
  "React Router": { topic: "React Router", skills: [] },
  "React Internationalization": { topic: "React internationalisation", skills: [] },
  "React Testing": { topic: "React testing", skills: ["testing"] },
  "React Redux": { topic: "Redux", skills: ["redux"] },
  "React Native": { topic: "React Native", role: "Mobile Developer", skills: ["react native"] },
  "React supported libraries & Integration": { topic: "React libraries", skills: [] },
  Miscellaneous: { topic: "React", skills: [] },
  "Modern React Features (React 18/19)": { topic: "Modern React", skills: [] },
};
const OUTDATED = /\b(v[345]|react (1[0-6]|0\.\d+)|mixins?|createclass|proptypes|legacy)\b/i;

export function parseReact(readme: string): RawQuestion[] {
  const source = "reactjs-interview-questions";
  return sections(readme, /^## (.+?)\s*$/).flatMap(({ match, text }) => {
    const group = REACT_TOPICS[match[1]];
    if (!group) return [];
    return sections(text, /^\s*\d+\.\s+### (.+?)\s*$/).flatMap(({ match: heading, text: answer }) => {
      const title = cleanTitle(heading[1]);
      if (OUTDATED.test(title)) return [];
      const body = cleanMarkdown(dedent(answer.replace(/^.*Back to Top.*$/gim, "").replace(/^\s*---\s*$/gm, "")));
      // A heading with no real answer under it is not worth showing.
      if (body.length < 80) return [];
      return [{
        source,
        title,
        body: clipBody(body),
        role: group.role ?? "Frontend Developer",
        round: "technical" as const,
        topic: group.topic,
        difficulty: "medium" as const,
        skills: skillTags(title, ["react", "javascript", ...group.skills]),
        answered: true,
        sourceUrl: blobUrl(source, "README.md", githubSlug(heading[1])),
      }];
    });
  });
}

// ---------------------------------------------------------------- JavaScript puzzles
export function parseJavascript(readme: string): RawQuestion[] {
  const source = "javascript-questions";
  return sections(readme, /^###### (\d+)\. (.+?)\s*$/).flatMap(({ match, text }) => {
    const [, number, heading] = match;
    const rest = text.replace(/^---\s*$/gm, "").replace(/<summary>[\s\S]*?<\/summary>/i, "\n\nAnswer\n");
    const body = cleanMarkdown(rest);
    if (!/answer:\s*[a-f]/i.test(body)) return [];
    const title = `${cleanTitle(heading, 160)} (JavaScript puzzle ${number})`;
    return [{
      source,
      title,
      body: clipBody(body),
      role: "Frontend Developer",
      round: "technical" as const,
      topic: "JavaScript",
      difficulty: "medium" as const,
      skills: ["javascript"],
      answered: true,
      sourceUrl: blobUrl(source, "README.md", githubSlug(`${number}. ${heading}`)),
    }];
  });
}

// ---------------------------------------------------------------- question lists without answers
/** Questions about the person rather than the job's technology. */
const PERSONAL = /\b(did you|have you|you've|you have (made|worked)|tell (me|us)|describe (your|a time|a recent)|talk about|your (favou?rite|preferred|own|experience|biggest|last|workflow)|do you (use|like|prefer|know|read)|are you|why we|desert island|shortcuts do you|can you name a lower-case)/i;

type Bullet = { question: string; followUps: string[] };

/** Top-level "* " items with the indented items under them. */
function bullets(markdown: string): Bullet[] {
  const out: Bullet[] = [];
  for (const line of markdown.replace(/\r\n?/g, "\n").split("\n")) {
    const top = /^\* (.+)$/.exec(line);
    const sub = /^\s+\* (.+)$/.exec(line);
    if (top) out.push({ question: top[1], followUps: [] });
    else if (sub) out.at(-1)?.followUps.push(sub[1]);
  }
  return out;
}

function listQuestion(item: Bullet, shared: Omit<RawQuestion, "title" | "body" | "skills" | "answered">, base: string[]): RawQuestion[] {
  // A line ending in a colon only introduces what follows it.
  if (PERSONAL.test(item.question) || item.question.trim().endsWith(":")) return [];
  const title = cleanTitle(item.question);
  const followUps = item.followUps.map((line) => `- ${cleanTitle(line, 400)}`);
  const body = [
    cleanMarkdown(item.question),
    followUps.length ? `Follow-ups:\n${followUps.join("\n")}` : "",
    "The source lists this question without a written answer.",
  ].filter(Boolean).join("\n\n");
  return [{ ...shared, title, body: clipBody(body), skills: skillTags(title, base), answered: false }];
}

const LINUX_SECTIONS: Record<string, { topic: string; difficulty: RawQuestion["difficulty"]; skills: string[]; role?: string }> = {
  general: { topic: "Linux", difficulty: "medium", skills: ["linux"] },
  simple: { topic: "Linux", difficulty: "easy", skills: ["linux"] },
  medium: { topic: "Linux", difficulty: "medium", skills: ["linux"] },
  hard: { topic: "Linux", difficulty: "hard", skills: ["linux"] },
  expert: { topic: "Linux", difficulty: "hard", skills: ["linux"] },
  network: { topic: "Networking", difficulty: "medium", skills: ["linux", "networking"] },
  mysql: { topic: "MySQL", difficulty: "medium", skills: ["sql", "mysql"], role: "Database Administrator" },
  devop: { topic: "DevOps", difficulty: "medium", skills: ["devops", "linux"], role: "DevOps Engineer" },
  demo: { topic: "Linux command line", difficulty: "medium", skills: ["linux", "shell scripting"] },
};

export function parseLinux(readme: string): RawQuestion[] {
  const source = "linux-sysadmin-interview-questions";
  return sections(readme, /^#{2,6} .*<a name='([a-z]+)'>/).flatMap(({ match, text }) => {
    const group = LINUX_SECTIONS[match[1]];
    if (!group) return [];
    return bullets(text).flatMap((item) =>
      listQuestion(item, {
        source,
        role: group.role ?? "System Administrator",
        round: "technical",
        topic: group.topic,
        difficulty: group.difficulty,
        sourceUrl: blobUrl(source, "README.md", match[1]),
      }, group.skills),
    );
  });
}

export const FRONTEND_FILES: Record<string, { topic: string; skills: string[]; role?: string }> = {
  javascript: { topic: "JavaScript", skills: ["javascript"] },
  html: { topic: "HTML", skills: ["html"] },
  css: { topic: "CSS", skills: ["css"] },
  network: { topic: "Web networking", skills: ["networking", "http"] },
  performance: { topic: "Web performance", skills: ["web performance"] },
  testing: { topic: "Testing", skills: ["testing"] },
};

export function parseFrontend(file: keyof typeof FRONTEND_FILES, markdown: string): RawQuestion[] {
  const source = "front-end-interview-questions";
  const group = FRONTEND_FILES[file];
  return bullets(markdown).flatMap((item) =>
    listQuestion(item, {
      source,
      role: group.role ?? "Frontend Developer",
      round: "technical",
      topic: group.topic,
      difficulty: "medium",
      sourceUrl: blobUrl(source, `src/questions/${file}-questions.md`),
    }, group.skills),
  );
}

// ---------------------------------------------------------------- system design
const DESIGN_STEPS = [
  "Use cases, constraints and stated assumptions",
  "A high-level design with its main components",
  "The core components in detail",
  "How to find bottlenecks and scale them, with the trade-offs",
];

function designQuestion(title: string, body: string, path: string, extra: Partial<RawQuestion> = {}): RawQuestion {
  return {
    source: "system-design-primer",
    title,
    body: clipBody(body),
    role: "Software Engineer",
    round: "system_design",
    topic: "System design",
    difficulty: "hard",
    skills: skillTags(title, ["system design"]),
    answered: true,
    sourceUrl: blobUrl("system-design-primer", path),
    ...extra,
  };
}

/** A worked solution: solutions/system_design/<name>/README.md */
export function parseDesignSolution(name: string, readme: string): RawQuestion[] {
  const title = /^# (.+)$/m.exec(readme)?.[1];
  if (!title) return [];
  const body = cleanMarkdown(readme.replace(/^# .+$/m, ""));
  return [designQuestion(cleanTitle(title), body, `solutions/system_design/${name}/README.md`, { checklist: DESIGN_STEPS })];
}

/** The primer's README: topic chapters, the list of further questions, and the object-oriented list. */
export function parseDesignReadme(readme: string): RawQuestion[] {
  const chapters = sections(readme, /^## (.+?)\s*$/);
  const first = chapters.findIndex((c) => c.match[1] === "Performance vs scalability");
  const last = chapters.findIndex((c) => c.match[1] === "Appendix");
  const topics = first < 0 ? [] : chapters.slice(first, last < 0 ? undefined : last).map(({ match, text }) => {
    const heading = cleanTitle(match[1]);
    const title = `System design: explain ${heading.charAt(0).toLowerCase()}${heading.slice(1)} and its trade-offs`;
    const body = cleanMarkdown(
      text.replace(/^#{3,6} Source\(s\) and further reading.*\n(?:(?!#{2,6} ).*\n?)*/gm, ""),
    );
    return designQuestion(title.replace(/: explain (dNS|cAP)/, (_, w: string) => `: explain ${w.toUpperCase()}`), body, "README.md", {
      difficulty: "medium",
      sourceUrl: blobUrl("system-design-primer", "README.md", githubSlug(match[1])),
    });
  });

  const further = [...readme.matchAll(/^\| (Design [^|[\]]+?|Return the top [^|]+?) \| \[/gm)].map((match) => {
    const title = cleanTitle(match[1]);
    const body = `${title}.\n\nWorkGraph note: state the use cases and constraints, sketch the high-level design, detail the core components, then explain how you would scale it. The source links to reading for this question.`;
    return designQuestion(title, body, "README.md", {
      checklist: DESIGN_STEPS,
      answered: false,
      sourceUrl: blobUrl("system-design-primer", "README.md", "additional-system-design-interview-questions"),
    });
  });

  const objects = [...readme.matchAll(/^\| (Design [^|]+?) \| \[[^\]]*\]\((solutions\/object_oriented_design\/[^)]+)\)/gm)].map(
    (match) => {
      const title = `${cleanTitle(match[1])} (object-oriented design)`;
      const body = `${cleanTitle(match[1])} as a set of classes.\n\nWorkGraph note: name the objects, what each is responsible for, and how they work together. The source has a worked solution in Python.`;
      return designQuestion(title, body, match[2], { topic: "Object-oriented design", difficulty: "medium", answered: false });
    },
  );
  return [...topics, ...further, ...objects];
}

// ---------------------------------------------------------------- algorithm guides
const GUIDE_PARTS = ["Introduction", "Time complexity", "Techniques", "Corner cases", "Things to look out for"];

/** apps/website/contents/algorithms/<topic>.md. Practice-problem link lists are left out. */
export function parseAlgorithm(name: string, markdown: string): RawQuestion[] {
  const source = "tech-interview-handbook";
  const id = /^id: (.+)$/m.exec(markdown)?.[1]?.trim();
  if (!id || name === "study-cheatsheet") return [];
  const subject = name.replace(/-/g, " ").replace(/^oop$/, "object-oriented programming");
  const parts = sections(markdown, /^## (.+?)\s*$/)
    .filter((part) => GUIDE_PARTS.includes(part.match[1]))
    .map((part) => {
      const text = part.text.replace(/^import .*$/gm, "").replace(/<[A-Z]\w*\s*\/>/g, "").replace(/^:::.*$/gm, "");
      return `${part.match[1]}\n\n${cleanMarkdown(text)}`;
    });
  if (parts.length === 0) return [];
  const title = `Coding interviews: what should you know about ${subject}?`;
  return [{
    source,
    title,
    body: clipBody(parts.join("\n\n")),
    role: "Software Engineer",
    round: "technical",
    topic: "Data structures and algorithms",
    difficulty: "medium",
    skills: skillTags(title, ["data structures", "algorithms", subject]),
    answered: true,
    sourceUrl: blobUrl(source, `apps/website/contents/algorithms/${name}.md`),
  }];
}

// ---------------------------------------------------------------- coding exercises
export function parseExercise(slug: string, files: { metadata: string; description: string }): RawQuestion[] {
  const source = "problem-specifications";
  const field = (name: string) => new RegExp(`^${name}\\s*=\\s*"((?:[^"\\\\]|\\\\.)*)"`, "m").exec(files.metadata)?.[1]?.replace(/\\"/g, '"');
  const name = field("title");
  const blurb = field("blurb");
  const body = cleanMarkdown(files.description.replace(/^# (Description|Instructions)\s*$/m, ""));
  if (!name || !blurb || body.length < 80 || slug === "hello-world") return [];
  const title = cleanTitle(`${name}: ${blurb}`);
  return [{
    source,
    title,
    body: clipBody(body),
    role: "Software Engineer",
    round: "coding",
    topic: "Coding exercises",
    difficulty: "medium",
    skills: skillTags(title, ["programming", "algorithms"]),
    answered: true,
    sourceUrl: `${repoUrl(source)}/tree/HEAD/exercises/${slug}`,
  }];
}

// ---------------------------------------------------------------- WorkGraph's own practice questions
const DIFFICULTY_LINE = new Set(["easy", "medium", "hard"]);

/**
 * WorkGraph's private practice files: "## topic | role | skill", then "### question", a difficulty line and "- " points a
 * strong answer covers. Our own text, so it is taken as written. The files are not in this repository.
 */
export function parsePractice(markdown: string): RawQuestion[] {
  return sections(markdown, /^## (.+?)\s*$/).flatMap(({ match, text }) => {
    const [topic, role, skill] = match[1].split("|").map((part) => part.trim());
    if (!topic || !role || !skill) throw new Error(`practice heading needs "topic | role | skill": ${match[1]}`);
    return sections(text, /^### (.+?)\s*$/).map(({ match: heading, text: rest }) => {
      const [difficulty, ...lines] = rest.split("\n").map((line) => line.trim()).filter(Boolean);
      const title = heading[1];
      if (!DIFFICULTY_LINE.has(difficulty) || lines.some((line) => !line.startsWith("- ")) || lines.length === 0) {
        throw new Error(`practice question is not "difficulty, then - points": ${title}`);
      }
      return {
        source: "workgraph" as const,
        title,
        body: `${title}\n\nAnswer as you would in an interview, then compare with the points below.`,
        checklist: lines.map((line) => line.slice(2)),
        role,
        round: "technical" as const,
        topic,
        difficulty: difficulty as RawQuestion["difficulty"],
        skills: [skill],
        sourceUrl: "",
        answered: true,
      };
    });
  });
}

// ---------------------------------------------------------------- data science theory
const LEVELS: Record<string, RawQuestion["difficulty"]> = { "👶": "easy", "⭐": "medium", "🚀": "hard" };

/** theory.md: a bold question ending in a level emoji, then the community's answer. */
export function parseDataScience(theory: string): RawQuestion[] {
  const source = "data-science-interviews";
  return sections(theory, /^\*\*(.+?)(👶|⭐|🚀)\uFE0F*\s*\*\*\s*$/u).flatMap(({ match, text }) => {
    const title = cleanTitle(match[1]);
    const answer = cleanMarkdown(text.split(/^## /m)[0].replace(/<br\s*\/?>/g, ""));
    if (answer.length < 80) return [];
    return [{
      source,
      title,
      body: clipBody(`${answer}\n\nWorkGraph note: the source's community wrote this answer. Check it before relying on it.`),
      role: "Data Scientist",
      round: "technical" as const,
      topic: "Machine learning theory",
      difficulty: LEVELS[match[2]],
      skills: ["machine learning"],
      sourceUrl: blobUrl(source, "theory.md"),
      answered: true,
    }];
  });
}

// ---------------------------------------------------------------- Android and machine learning lists
const ASKS = /\?$|^(what|how|why|when|which|explain|describe|difference|differentiate|compare|can|is|does|do)\b/i;
const LINKS_ONLY = "This question has no written answer here. The source links to answers.";

type ListGroup = { topic: string; role: string; skills: string[] };

function titleOnly(source: "android-interview-questions" | "ml-interview-questions", group: ListGroup, heading: string, line: string): RawQuestion[] {
  const title = cleanTitle(line);
  if (PERSONAL.test(title) || !ASKS.test(title)) return [];
  return [{
    source,
    title,
    body: `${title}\n\n${LINKS_ONLY}`,
    role: group.role,
    round: "technical",
    topic: group.topic,
    difficulty: "medium",
    skills: group.skills,
    sourceUrl: blobUrl(source, "README.md", githubSlug(heading)),
    answered: false,
  }];
}

const mobile = (topic: string, skill: string): ListGroup => ({ topic, role: "Mobile Developer", skills: [skill] });
const ANDROID_SECTIONS: Record<string, ListGroup> = {
  Kotlin: mobile("Kotlin", "kotlin"),
  Android: mobile("Android", "android"),
  "Android Libraries": mobile("Android", "android"),
  "Android Architecture": mobile("Android", "android"),
  "Android System Design": mobile("Android", "android"),
  "Android Unit Testing": mobile("Android", "android"),
  "Android Tools And Technologies": mobile("Android", "android"),
  "Jetpack Compose": mobile("Android", "android"),
  Java: { topic: "Java", role: "Java Developer", skills: ["java"] },
  "Other Topics": mobile("Android", "android"),
};

export function parseAndroid(readme: string): RawQuestion[] {
  return sections(readme, /^### (.+?)\s*$/).flatMap(({ match, text }) => {
    const group = ANDROID_SECTIONS[match[1]];
    if (!group) return [];
    return [...text.matchAll(/^\* \*\*(.+?)\*\*/gm)].flatMap((item) =>
      titleOnly("android-interview-questions", group, match[1], item[1]),
    );
  });
}

const ML_SECTIONS = new Set([
  "Fundamentals of Machine Learning",
  "Algorithms",
  "Data Preprocessing and Feature Engineering",
  "Optimization",
  "Deep Learning",
  "NLP",
  "Computer Vision",
  "Large Language Model",
  "Model Evaluation",
  "System Design and MLOps",
  "Probability and Statistics",
]);

export function parseMachineLearning(readme: string): RawQuestion[] {
  const group = { topic: "Machine learning", role: "Machine Learning Engineer", skills: ["machine learning"] };
  return sections(readme, /^### (.+?)\s*$/).flatMap(({ match, text }) => {
    if (!ML_SECTIONS.has(match[1])) return [];
    return [...text.matchAll(/^- (.+)\n[ \t]+- Answer/gm)].flatMap((item) =>
      titleOnly("ml-interview-questions", group, match[1], item[1]),
    );
  });
}
