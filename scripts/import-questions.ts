/**
 * Builds the bundled open-source question bank from local clones of the sources.
 *
 *   1. Clone each repository in lib/questions/open-source/sources.ts into one folder,
 *      named after the repository (for example <dir>/system-design-primer).
 *   2. Read each LICENSE again.
 *   3. npx tsx scripts/import-questions.ts <dir>
 *
 * The clones are data only: nothing in them is run.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { buildBank } from "../lib/questions/open-source/build";
import {
  FRONTEND_FILES,
  parseAlgorithm,
  parseDesignReadme,
  parseDesignSolution,
  parseExercise,
  parseFrontend,
  parseJavascript,
  parseLinux,
  parseReact,
} from "../lib/questions/open-source/parsers";
import { OPEN_SOURCES, type OpenSourceId } from "../lib/questions/open-source/sources";
import type { RawQuestion } from "../lib/questions/open-source/types";

const dir = process.argv[2];
if (!dir) throw new Error("usage: npx tsx scripts/import-questions.ts <folder with the clones>");
const out = fileURLToPath(new URL("../lib/questions/open-source/data/", import.meta.url));

const folder = (id: OpenSourceId) => join(dir, OPEN_SOURCES[id].repo.split("/")[1]);
const read = (id: OpenSourceId, ...path: string[]) => readFileSync(join(folder(id), ...path), "utf8");
const list = (id: OpenSourceId, ...path: string[]) => readdirSync(join(folder(id), ...path)).sort();

const licences = Object.fromEntries(
  (Object.keys(OPEN_SOURCES) as OpenSourceId[]).map((id) => {
    const text = read(id, OPEN_SOURCES[id].licenceFile).replace(/\r\n?/g, "\n").trim();
    const commit = execFileSync("git", ["-C", folder(id), "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
    return [id, { commit, text }];
  }),
);

const primer = "system-design-primer";
const algorithms = ["apps", "website", "contents", "algorithms"];

// Sources with written answers come first: they win a duplicate.
const raw: RawQuestion[] = [
  ...list(primer, "solutions", "system_design")
    .filter((name) => existsSync(join(folder(primer), "solutions", "system_design", name, "README.md")))
    .flatMap((name) => parseDesignSolution(name, read(primer, "solutions", "system_design", name, "README.md"))),
  ...parseDesignReadme(read(primer, "README.md")),
  ...parseReact(read("reactjs-interview-questions", "README.md")),
  ...parseJavascript(read("javascript-questions", "README.md")),
  ...list("tech-interview-handbook", ...algorithms)
    .filter((file) => file.endsWith(".md"))
    .flatMap((file) => parseAlgorithm(file.slice(0, -3), read("tech-interview-handbook", ...algorithms, file))),
  ...list("problem-specifications", "exercises").flatMap((slug) => {
    const base = join(folder("problem-specifications"), "exercises", slug);
    const description = ["instructions.md", "description.md"].find((file) => existsSync(join(base, file)));
    if (!description || existsSync(join(base, ".deprecated"))) return [];
    return parseExercise(slug, {
      metadata: readFileSync(join(base, "metadata.toml"), "utf8"),
      description: readFileSync(join(base, description), "utf8"),
    });
  }),
  ...Object.keys(FRONTEND_FILES).flatMap((file) =>
    parseFrontend(file, read("front-end-interview-questions", "src", "questions", `${file}-questions.md`)),
  ),
  ...parseLinux(read("linux-sysadmin-interview-questions", "README.md")),
];

const previous = <T>(name: string): T => JSON.parse(readFileSync(join(out, name), "utf8")) as T;
const bank = buildBank(
  raw,
  existsSync(join(out, "index.json")) ? { index: previous("index.json"), content: previous("content.json") } : undefined,
);
const write = (name: string, value: unknown) => writeFileSync(join(out, name), `${JSON.stringify(value, null, 1)}\n`);
write("index.json", bank.index);
write("content.json", bank.content);
write("licences.json", licences);

const count = (key: "source" | "topic") =>
  bank.index.reduce<Record<string, number>>((all, q) => ({ ...all, [q[key]]: (all[q[key]] ?? 0) + 1 }), {});
console.log({ read: raw.length, kept: bank.index.length, bySource: count("source"), byTopic: count("topic") });
