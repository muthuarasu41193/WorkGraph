/**
 * Builds WorkGraph's private practice seed and lists the titles and tags in the bundled index.
 *
 *   npx tsx scripts/practice-seed.ts <folder with the private .md files> <output .sql>
 *
 * Both paths must be outside this repository, which is public. Prints counts only, never text.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { parsePractice } from "../lib/questions/open-source/parsers";
import { listPractice, practiceSeedSql } from "../lib/questions/open-source/practice-seed";

const [dir, out] = process.argv.slice(2);
if (!dir || !out) throw new Error("usage: npx tsx scripts/practice-seed.ts <private folder> <output .sql>");
const repo = fileURLToPath(new URL("../", import.meta.url));
for (const path of [dir, out]) {
  if (`${resolve(path)}${sep}`.toLowerCase().startsWith(repo.toLowerCase())) {
    throw new Error(`${path} is inside the repository, which is public`);
  }
}

const questions = readdirSync(dir)
  .filter((file) => file.endsWith(".md"))
  .sort()
  .flatMap((file) => parsePractice(readFileSync(join(dir, file), "utf8").replace(/\r\n?/g, "\n")));

const data = join(repo, "lib/questions/open-source/data");
const read = (name: string) => JSON.parse(readFileSync(join(data, name), "utf8"));
const bank = listPractice({ index: read("index.json"), content: read("content.json") }, questions);
writeFileSync(join(data, "index.json"), `${JSON.stringify(bank.index, null, 1)}\n`);
writeFileSync(out, practiceSeedSql(questions));
console.log({ questions: questions.length, listed: bank.index.length });
