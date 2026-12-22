/** Matching the real bundled bank against sample job descriptions from many fields. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import index from "../open-source/data/index.json";
import { matchBank, matchOpenJobs, toBankQuestions, WANTED_QUESTIONS, type BankQuestion } from "../match/match.ts";
import { detectSkills, plainText } from "../match/skills.ts";
import type { OpenQuestionMeta } from "../open-source/types.ts";
import type { QuestionSummary } from "../taxonomy.ts";

import { SAMPLE_JDS } from "./job-descriptions.ts";

const META = index as OpenQuestionMeta[];
const bank: BankQuestion[] = META.map((meta) => ({
  id: meta.id,
  companySlug: "open-source-practice",
  title: meta.title,
  role: meta.role,
  round: meta.round,
  topic: meta.topic,
  difficulty: meta.difficulty,
  experienceLevel: "any",
  driveType: "any",
  location: null,
  label: "practice",
  lastReportedOn: null,
  skills: meta.skills,
}));

const topics = (jd: string) => new Set(matchBank(jd, bank).matches.map((m) => m.question.topic));
const keys = (jd: string) => detectSkills(jd).map((s) => s.key);

describe("skills read from a job description", () => {
  it("is not fooled by words that only look like web or cloud skills", () => {
    const found = keys(SAMPLE_JDS.mechanical);
    for (const wrong of ["react", "angular", "aws", "shell scripting", "networking", "javascript"]) {
      assert.ok(!found.includes(wrong), `${wrong} in mechanical`);
    }
    assert.ok(found.includes("mechanical"));
  });

  it("reads lists, versions and punctuation", () => {
    assert.deepEqual(new Set(keys("html, react, css3, Node.js, C++, C#, .NET")),
      new Set(["html", "react", "css", "javascript", "cpp", "csharp"]));
    assert.ok(!keys("Apply at https://example.com/jobs").includes("http"));
    assert.ok(!keys("A NoSQL store").includes("sql"));
  });

  it("stays fast on hostile input", () => {
    const started = Date.now();
    for (const text of ["\n".repeat(12_000), "a".repeat(12_000), "react ".repeat(2000), "<".repeat(12_000)]) {
      detectSkills(plainText(text));
      matchBank(text, bank);
    }
    assert.ok(Date.now() - started < 4000, `took ${Date.now() - started} ms`);
  });
});

describe("bank matches", () => {
  it("returns React, JavaScript and CSS questions for a React job, and no Linux ones", () => {
    const result = matchBank(SAMPLE_JDS.react, bank);
    assert.ok(result.matches.length >= WANTED_QUESTIONS);
    assert.equal(result.wanted, 0);
    const found = topics(SAMPLE_JDS.react);
    assert.ok(result.matches.some((m) => m.skill === "redux") && found.has("CSS"));
    assert.ok(!found.has("Linux") && !found.has("System design") && !found.has("MySQL"));
  });

  it("returns Linux, networking and database questions for a sysadmin job", () => {
    const result = matchBank(SAMPLE_JDS.linux, bank);
    assert.equal(result.wanted, 0);
    assert.ok(result.matches.length >= WANTED_QUESTIONS);
    for (const { question } of result.matches) {
      assert.ok(question.skills.some((s) => ["linux", "sql", "devops"].includes(s)), question.title);
    }
  });

  it("asks for predicted questions when the job's main technology is not in the bank", () => {
    for (const field of ["java", "data", "ml", "security", "qa", "embedded", "electronics", "mechanical", "civil"] as const) {
      assert.equal(matchBank(SAMPLE_JDS[field], bank).wanted, WANTED_QUESTIONS, field);
    }
  });

  it("never gives a non-software job web or software questions", () => {
    for (const field of ["embedded", "electronics", "mechanical", "civil", "security"] as const) {
      assert.deepEqual(matchBank(SAMPLE_JDS[field], bank).matches, [], field);
    }
  });

  it("returns nothing for React topics a JavaScript-only job does not name", () => {
    const found = topics("Node.js and JavaScript developer");
    assert.deepEqual(found, new Set(["JavaScript"]));
  });

  it("asks for predicted questions when the main technology is missing, whatever the side skills", () => {
    for (const jd of [
      "Java, Spring Boot, Hibernate, REST APIs, MySQL, microservices",
      "Angular 17, TypeScript, RxJS, REST, HTML, SCSS",
      "Vue.js, JavaScript, HTML, CSS",
      "PHP Laravel developer. MySQL, HTML, CSS",
      "PostgreSQL DBA on Linux",
      "Python Developer. Django, REST API, PostgreSQL, unit testing, Git, Linux",
    ]) {
      const result = matchBank(jd, bank);
      assert.equal(result.wanted, WANTED_QUESTIONS, jd);
      assert.equal(result.onTopic, false, jd);
    }
  });

  it("gives a sales job nothing technical from the bank", () => {
    assert.deepEqual(matchBank("Sales Executive\nSell our DevOps and Linux platform", bank).matches, []);
  });

  it("matches a company's open posts, five at most", () => {
    const jobs = [{ title: "React Developer", description: "<p>React &amp; CSS</p>" }];
    const found = matchOpenJobs(jobs, bank);
    assert.equal(found.length, 5);
    assert.deepEqual(matchOpenJobs([], bank), []);
    assert.deepEqual(matchOpenJobs([{ title: "Android Developer", description: "Kotlin, REST APIs" }], bank), []);
    assert.deepEqual(matchOpenJobs([{ title: "Civil Engineer", description: SAMPLE_JDS.civil }], bank), []);
  });

  it("ignores questions that are not from the open bank", () => {
    const own = { ...bank[0], id: "00000000-0000-4000-8000-000000000001" } as QuestionSummary;
    assert.deepEqual(toBankQuestions([own], () => null), []);
  });
});
