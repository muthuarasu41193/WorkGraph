/**
 * WorkGraph's own practice questions. Their answers are not in this repository: the bundled index
 * holds only titles and tags, and the text is loaded into the database from a private SQL file.
 * scripts/practice-seed.ts builds both from the private source files.
 */
import { passesQuality, questionId, type Bank } from "./build";
import { OPEN_BANK, WORKGRAPH_PRACTICE } from "./sources";
import type { OpenQuestionMeta, RawQuestion } from "./types";

export const SEED_BATCH = 100;

function check(questions: readonly RawQuestion[]): void {
  const bad = questions.filter((q) => q.source !== WORKGRAPH_PRACTICE || !passesQuality(q));
  // The position, not the text: this can reach a log.
  if (bad.length) throw new Error(`${bad.length} practice questions fail the checks, first at ${questions.indexOf(bad[0])}`);
}

const metaOf = ({ body, checklist, ...meta }: RawQuestion): OpenQuestionMeta => ({ id: questionId(meta.role, meta.title), ...meta });

/**
 * The bundled bank with our titles and tags in front. One already listed is never dropped, because
 * its row may be in the database.
 */
export function listPractice(bank: Bank, questions: readonly RawQuestion[]): Bank {
  check(questions);
  const ours = questions.map(metaOf);
  const ids = new Set(ours.map((q) => q.id));
  const kept = bank.index.filter((q) => !ids.has(q.id));
  const index = [...ours, ...kept.filter((q) => q.source === WORKGRAPH_PRACTICE), ...kept.filter((q) => q.source !== WORKGRAPH_PRACTICE)];
  return { index, content: bank.content };
}

const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;
const textArray = (values: readonly string[]) => `array[${values.map(literal).join(", ")}]::text[]`;

/** SQL that adds the questions and their answers. Safe to run again: existing rows are left alone. */
export function practiceSeedSql(questions: readonly RawQuestion[]): string {
  check(questions);
  const out = [
    "-- PRIVATE: original WorkGraph Practice questions. Never commit this file to the public repo.",
    "-- Run AFTER supabase/question-bank-run-now.sql. Safe to run again: existing rows, including",
    "-- admin edits and takedowns, are left as they are.",
    "-- NOT REVIEWED BY A PERSON: every item is stored with reviewed_at empty.",
    "",
    "begin;",
    "",
    `insert into public.question_companies (slug, name) values (${literal(OPEN_BANK.slug)}, ${literal(OPEN_BANK.name)})`,
    "on conflict (slug) do nothing;",
  ];
  for (let start = 0; start < questions.length; start += SEED_BATCH) {
    const batch = questions.slice(start, start + SEED_BATCH);
    const rows = batch.map((q) => {
      const values = [questionId(q.role, q.title), OPEN_BANK.slug, q.title, q.role, q.round, q.topic, q.difficulty].map(literal);
      return `  (${values.join(", ")}, 'practice', 'published', 'seed')`;
    });
    const texts = batch.map((q) => `  (${literal(questionId(q.role, q.title))}::uuid, ${literal(q.body)}, ${textArray(q.checklist ?? [])})`);
    out.push(
      "",
      "insert into public.questions (id, company_slug, title, role, round, topic, difficulty, label, status, origin) values",
      `${rows.join(",\n")}`,
      "on conflict do nothing;",
      "insert into public.question_content (question_id, body, checklist)",
      "select v.id, v.body, v.checklist from (values",
      `${texts.join(",\n")}`,
      ") as v (id, body, checklist)",
      "join public.questions q on q.id = v.id",
      "on conflict (question_id) do nothing;",
    );
  }
  out.push("", "commit;", "");
  return out.join("\n");
}
