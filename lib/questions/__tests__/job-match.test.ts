/** Matching the real bundled bank against sample job descriptions from many fields. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import index from "../open-source/data/index.json";
import { gate, matchBank, matchOpenJobs, toBankQuestions, WANTED_QUESTIONS, type BankQuestion } from "../match/match.ts";
import { detectSkills, plainText, SKILL_KEYS } from "../match/skills.ts";
import type { OpenQuestionMeta } from "../open-source/types.ts";
import type { QuestionSummary } from "../taxonomy.ts";

import { SAMPLE_JDS, UNCOVERED_JD } from "./job-descriptions.ts";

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
  source: meta.source,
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

  it("is not fooled by the same word in another field", () => {
    for (const [text, wrong] of [
      ["Cooling airflow and duct design for HVAC", "airflow"],
      ["You will be embedded in the sales team", "embedded"],
      ["Train transformers for language tasks", "electrical"],
      ["Analyst at Example Holdings PLC", "electrical"],
      ["Surveying customers about the product", "civil"],
      ["Quality assurance of welded test cases on the line", "qa"],
    ]) {
      assert.ok(!keys(text).includes(wrong), `${wrong} in: ${text}`);
    }
    const welding = "Mechanical Engineer\nWeld pressure vessels to AWS standards. Study wing flutter.";
    const found = matchBank(welding, bank).matches.map((m) => m.skill);
    assert.ok(found.includes("mechanical") && !found.includes("aws") && !found.includes("flutter"));
  });

  it("reads trade wording and leaves look-alike words alone", () => {
    for (const [text, skill] of [
      ["PLC Programmer. Program Siemens PLCs for automation lines", "electrical"],
      ["Hands-on PLC troubleshooting required", "electrical"],
      ["Maintain motors, transformers, and breakers", "electrical"],
      ["Quality Assurance Engineer. Write test cases and execute test plans", "qa"],
      ["Senior QA for API testing and automation testing", "qa"],
      ["Tools: Python, Airflow", "airflow"],
      ["Embedded SW Engineer", "embedded"],
      ["Surveying and levelling using total station", "civil"],
      ["Data Scientist: statistics and regression", "machine learning"],
      ["Experience in Swift.", "swift"],
    ]) {
      assert.ok(keys(text).includes(skill), `${skill} missing: ${text}`);
    }
    for (const [text, wrong] of [
      ["We are part of Barclays PLC, a global bank", "electrical"],
      ["A subsidiary of Tesco PLC, the retailer", "electrical"],
      ["Install guard rails and handrails", "ruby"],
      ["Prepare a volumetric flask", "django"],
      ["Track CPI and SPI for the project", "embedded"],
      ["Swift resolution of tickets", "swift"],
      ["Run incident response and fire drills", "security"],
      ["Measure clock jitter and flutter", "flutter"],
    ]) {
      assert.ok(!keys(text).includes(wrong), `${wrong} in: ${text}`);
    }
  });

  it("has at least five questions for every skill it reads", () => {
    for (const key of SKILL_KEYS) {
      // What the job can actually be shown, not merely what is tagged.
      const count = bank.filter((q) => gate(q).includes(key)).length;
      assert.ok(count >= WANTED_QUESTIONS, `${key}: ${count}`);
    }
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

  it("returns relevant questions for every sample job, with no AI call", () => {
    // The skills each sample's questions must come from.
    const expected: Record<keyof typeof SAMPLE_JDS, string[]> = {
      react: ["react"], linux: ["linux"], java: ["java"], data: ["spark", "airflow"], ml: ["machine learning"],
      security: ["security"], qa: ["qa"], embedded: ["embedded"], electronics: ["electronics"],
      mechanical: ["mechanical"], civil: ["civil"], devops: ["kubernetes", "docker", "terraform", "aws"],
      cloud: ["azure", "gcp"], android: ["android", "kotlin"], ios: ["swift"], flutter: ["flutter"],
      electrical: ["electrical"], analyst: ["analytics", "sql"], dba: ["postgresql", "nosql", "redis"],
      dotnet: ["csharp"], python: ["python", "django"], cpp: ["cpp"], go: ["go", "graphql"], rust: ["rust"],
      ruby: ["ruby"], php: ["php"], angular: ["angular"], vue: ["vue"],
    };
    for (const [field, needed] of Object.entries(expected) as [keyof typeof SAMPLE_JDS, string[]][]) {
      const result = matchBank(SAMPLE_JDS[field], bank);
      assert.ok(result.matches.length >= WANTED_QUESTIONS, `${field}: ${result.matches.length}`);
      assert.equal(result.wanted, 0, `${field} uncovered: ${result.uncovered.join(", ")}`);
      const skills = new Set(result.matches.map((m) => m.skill));
      for (const skill of needed) assert.ok(skills.has(skill), `${field} has no ${skill} question`);
    }
  });

  it("never gives a non-software job web or software questions", () => {
    const software = new Set(["React", "JavaScript", "CSS", "HTML", "Coding exercises", "System design", "Linux"]);
    for (const field of ["electronics", "electrical", "mechanical", "civil"] as const) {
      for (const { question } of matchBank(SAMPLE_JDS[field], bank).matches) {
        assert.ok(!software.has(question.topic), `${field}: ${question.title}`);
      }
    }
  });

  it("matches none of our own questions until their seed has run", () => {
    // Before the seed, the database holds only what the loader writes.
    const unseeded = bank.filter((q) => q.source !== "workgraph");
    for (const field of Object.keys(SAMPLE_JDS) as (keyof typeof SAMPLE_JDS)[]) {
      const result = matchBank(SAMPLE_JDS[field], unseeded);
      assert.ok(result.matches.every((m) => m.question.source !== "workgraph"));
    }
    const electrical = matchBank(SAMPLE_JDS.electrical, unseeded);
    assert.deepEqual(electrical.matches, []);
    assert.equal(electrical.wanted, WANTED_QUESTIONS);
  });

  it("asks for predicted questions for a field the bank does not have", () => {
    const result = matchBank(UNCOVERED_JD, bank);
    assert.deepEqual(result.matches, []);
    assert.equal(result.wanted, WANTED_QUESTIONS);
  });

  it("returns nothing for React topics a JavaScript-only job does not name", () => {
    const found = topics("Node.js and JavaScript developer");
    assert.deepEqual(found, new Set(["JavaScript"]));
  });

  it("gives a sales job nothing technical from the bank", () => {
    assert.deepEqual(matchBank("Sales Executive\nSell our DevOps and Linux platform", bank).matches, []);
  });

  it("matches a company's open posts, five at most", () => {
    const jobs = [{ title: "React Developer", description: "<p>React &amp; CSS</p>" }];
    const found = matchOpenJobs(jobs, bank);
    assert.equal(found.length, 5);
    assert.deepEqual(matchOpenJobs([], bank), []);
    assert.ok(matchOpenJobs([{ title: "Civil Engineer", description: SAMPLE_JDS.civil }], bank).every((q) => /civil|cad/i.test(q.topic)));
    assert.deepEqual(matchOpenJobs([{ title: "Chemical Engineer", description: UNCOVERED_JD }], bank), []);
  });

  it("ignores questions that are not from the open bank", () => {
    const own = { ...bank[0], id: "00000000-0000-4000-8000-000000000001" } as QuestionSummary;
    assert.deepEqual(toBankQuestions([own], () => null), []);
  });
});
