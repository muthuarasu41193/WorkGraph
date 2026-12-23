import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { filterQuestions, parseFilters } from "../../filters.ts";
import type { QuestionSummary, Round } from "../../taxonomy.ts";
import { buildBank, passesQuality, questionId } from "../build.ts";
import content from "../data/content.json" with { type: "json" };
import index from "../data/index.json" with { type: "json" };
import { parseAlgorithm, parseAndroid, parseDataScience, parseExercise, parseLinux, parseMachineLearning, parsePractice, parseReact } from "../parsers.ts";
import { listPractice } from "../practice-seed.ts";
import { isFreeToRead, OPEN_SOURCES } from "../sources.ts";
import { syncAllowed } from "../sync-server.ts";
import { cleanMarkdown, clipBody, splitBlocks } from "../text.ts";
import type { RawQuestion } from "../types.ts";

const sample: RawQuestion = {
  source: "reactjs-interview-questions",
  title: "What is a higher-order component?",
  body: "A function that takes a component and returns a new one.",
  role: "Frontend Developer",
  round: "technical",
  topic: "React",
  difficulty: "medium",
  skills: ["react"],
  sourceUrl: "https://github.com/sudheerj/reactjs-interview-questions",
  answered: true,
};

describe("cleaning source text", () => {
  it("drops HTML, images and link addresses but keeps code as written", () => {
    const out = cleanMarkdown(
      "See [the **docs**](javascript:alert(1)) <img src=x onerror=alert(1)> ![p](a.png) `<div>`\n```js\n<script>a</script>\n```",
    );
    assert.equal(out, "See the docs   <div>\n\n```\n<script>a</script>\n```");
    assert.deepEqual(splitBlocks(out).map((b) => b.code), [false, true]);
  });

  it("never leaves a code fence open when shortening", () => {
    const long = clipBody(`intro\n\n\`\`\`\n${"x = 1\n".repeat(2000)}\`\`\``);
    assert.equal((long.match(/^```/gm) ?? []).length % 2, 0);
    assert.ok(long.length <= 8000);
  });
});

describe("parsers", () => {
  it("reads numbered React questions and survives a fence the source never closed", () => {
    const readme = [
      "## Core React",
      "1. ### What is React?",
      "   React is a library for building user interfaces out of small reusable components.",
      "   ### A sub heading is part of the answer",
      "   ```js",
      "2. ### What is JSX?",
      "   JSX is a syntax extension that lets you write elements inside JavaScript source files.",
      "## Old Q&A",
      "3. ### What is skipped?",
      "   Anything in the old section is left out, however long the answer under it happens to be.",
    ].join("\n");
    const out = parseReact(readme);
    assert.deepEqual(out.map((q) => q.title), ["What is React?", "What is JSX?"]);
    assert.match(out[0].body, /sub heading/);
  });

  it("skips personal questions in a list and says there is no answer", () => {
    const out = parseLinux(
      "#### <a name='simple'>Simple:</a>\n* What is the sticky bit?\n* Tell me about your last project.\n#### <a name='fun'>Fun:</a>\n* What is skipped here?",
    );
    assert.deepEqual(out.map((q) => [q.title, q.difficulty]), [["What is the sticky bit?", "easy"]]);
    assert.match(out[0].body, /without a written answer/);
  });

  it("leaves practice-problem link lists out of the algorithm guides", () => {
    const [q] = parseAlgorithm(
      "heap",
      "---\nid: heap\n---\n## Techniques\nKeep a min heap of size k.\n## Essential questions\n- [Merge](https://leetcode.com/problems/x/)",
    );
    assert.doesNotMatch(q.body, /leetcode|Merge/i);
  });

  it("builds a coding question from an exercise", () => {
    const [q] = parseExercise("leap", {
      metadata: 'title = "Leap"\nblurb = "Decide whether a year is a leap year."',
      description: `# Instructions\n\n${"Explain how the rule for leap years works. ".repeat(3)}`,
    });
    assert.equal(q.round, "coding");
    assert.equal(q.title, "Leap: Decide whether a year is a leap year.");
  });
});

describe("the Phase C sources", () => {
  it("reads a practice question with its points, and refuses a malformed one", () => {
    const [q] = parsePractice("## Widgets | Widget Engineer | widgets\n### What is a sample widget for?\neasy\n- Sample point\n");
    assert.deepEqual([q.source, q.topic, q.role, q.skills, q.checklist], ["workgraph", "Widgets", "Widget Engineer", ["widgets"], ["Sample point"]]);
    assert.equal(passesQuality(q), true);
    assert.equal(isFreeToRead(q), false);
    assert.throws(() => parsePractice("## A | B | c\n### A question with no level?\n- point"));
  });

  it("reads theory questions with their level and keeps CC BY free", () => {
    const [q] = parseDataScience(`## Trees\n\n**What is a decision tree? 👶**\n\n${"A tree splits the data on features. ".repeat(3)}\n\n<br/>\n\n## Next\nnot the answer`);
    assert.equal(q.title, "What is a decision tree?");
    assert.equal(q.difficulty, "easy");
    assert.doesNotMatch(q.body, /not the answer/);
    assert.equal(isFreeToRead(q), true);
  });

  it("takes only the questions from the link lists", () => {
    const android = parseAndroid("### Kotlin\n* **What is a data class?** - [Blog](https://x.test)\n* **15 Kotlin questions**: see\n### Contact\n* **What is skipped?**");
    assert.deepEqual(android.map((q) => [q.title, q.answered]), [["What is a data class?", false]]);
    const ml = parseMachineLearning("### Optimization\n- What is momentum?\n    - Answer: [x](https://x.test)\n- RAG\n");
    assert.deepEqual(ml.map((q) => q.title), ["What is momentum?"]);
  });

  it("bundles our own questions as titles and tags only, with no text", () => {
    const ours = index.filter((q) => q.source === "workgraph");
    assert.ok(ours.length >= 350);
    for (const q of ours) {
      assert.equal(q.id, questionId(q.role, q.title));
      assert.equal(q.id in content, false, q.id);
      assert.deepEqual(Object.keys(q).sort(), ["answered", "difficulty", "id", "role", "round", "skills", "source", "sourceUrl", "title", "topic"]);
    }
    assert.ok(index.every((q) => q.source === "workgraph" || q.id in content));
  });

  it("keeps our questions through an import that cannot see their text", () => {
    const [ours] = parsePractice("## Widgets | Widget Engineer | widgets\n### What is a sample widget for?\neasy\n- Sample point\n");
    const listed = listPractice({ index: [], content: {} }, [ours]);
    assert.equal(listed.index.length, 1);
    assert.deepEqual(listed.content, {});
    // The same title from an open source loses to ours, so no second copy appears.
    const copy = { ...ours, source: "reactjs-interview-questions" as const, sourceUrl: "https://github.com/x/y", role: "Other role" };
    assert.deepEqual(buildBank([copy], listed), listed);
    assert.deepEqual(buildBank([], listed), listed);
  });
});

describe("quality and duplicates", () => {
  it("keeps the first of two questions with the same meaningful words", () => {
    const bank = buildBank([sample, { ...sample, title: "Explain a higher-order component" }]);
    assert.equal(bank.index.length, 1);
    assert.equal(bank.index[0].title, sample.title);
  });

  it("rejects rows the database would refuse, and links outside GitHub", () => {
    assert.equal(passesQuality(sample), true);
    assert.equal(passesQuality({ ...sample, title: "Too short" }), false);
    assert.equal(passesQuality({ ...sample, body: "x".repeat(8001) }), false);
    assert.equal(passesQuality({ ...sample, sourceUrl: "javascript:alert(1)" }), false);
  });

  it("gives the same id to the same question, shaped like a UUID", () => {
    assert.equal(questionId("a", "b"), questionId("a", "b"));
    assert.match(questionId("a", "b"), /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it("names a licence that allows commercial use for every source", () => {
    for (const source of Object.values(OPEN_SOURCES)) assert.match(source.licence, /^(MIT|CC BY 4\.0|Unlicense|Apache-2\.0)$/);
  });
});

describe("importing again", () => {
  it("keeps the id when a title changes upstream, and keeps rows that disappeared", () => {
    const gone = { ...sample, title: "What is a portal used for?", body: "A portal renders children elsewhere." };
    const first = buildBank([sample, gone]);
    const second = buildBank([{ ...sample, title: "What exactly is a higher-order component?" }], first);
    assert.deepEqual(second.index.map((q) => q.id), first.index.map((q) => q.id));
    assert.equal(second.index[0].title, sample.title);
  });
});

describe("source links and reference links", () => {
  it("keeps attribution addresses and drops reference definitions", () => {
    assert.equal(cleanMarkdown("Source: [Patterns](https://example.com/p)"), "Source: Patterns (https://example.com/p)");
    assert.equal(cleanMarkdown("Read [this][a] and [b].\n\n[a]: https://x.test\n[b]: https://y.test"), "Read this and b.");
  });
});

describe("rounds shown", () => {
  const rounds: Round[] = ["aptitude", "coding", "technical", "system_design", "managerial", "hr"];
  const questions = rounds.map((round) => ({ id: round, round, label: "practice" }) as QuestionSummary);
  const shown = (round?: string) => filterQuestions(questions, parseFilters({ round })).map((q) => q.id);

  it("shows technical rounds until another is chosen", () => {
    assert.deepEqual(shown(), ["coding", "technical", "system_design"]);
    assert.deepEqual(shown("hr"), ["hr"]);
    assert.deepEqual(shown("all"), rounds);
  });
});

describe("where the sync may write", () => {
  it("runs on the live site only, unless switched", () => {
    assert.equal(syncAllowed({ VERCEL_ENV: "production" }), true);
    assert.equal(syncAllowed({ VERCEL_ENV: "preview" }), false);
    assert.equal(syncAllowed({}), false);
    assert.equal(syncAllowed({ VERCEL_ENV: "production", OPEN_QUESTIONS_SYNC: "off" }), false);
  });
});
