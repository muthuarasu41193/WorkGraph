import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildAutoPreview, buildFullContent, mapVaultExperienceRow } from "../../vault";
import { splitCodeBlocks } from "../code-blocks";
import { buildGuideAccess } from "../guide-content";
import { buildGuideOverview, buildLockedContents } from "../reading";
import { normalizeRounds, roundsContentProblem, roundsProblem } from "../studio";

const QUESTION = {
  id: "q-abc123",
  question: "How would you charge a retried payment only once?",
  category: "technical",
  difficulty: "hard",
  skill: "Reliability",
  answered: "I used an idempotency key.",
  why: "Retries happen.",
  code: "if (seen(key)) return;",
};

const ROUND = {
  name: "System design",
  description: "A whiteboard session.",
  format: "Video call",
  difficulty: "hard",
  topics: ["Payments", "Queues"],
  skills: ["System design"],
  advice: "Draw failure cases first.",
  tips: "Ask about scale.",
  questions: [QUESTION],
};

const read = (rounds: unknown) => mapVaultExperienceRow({ id: "g", rounds_data: rounds }).rounds_data;

describe("round and question fields", () => {
  it("survive both reading and saving", () => {
    for (const [round] of [read([ROUND]), normalizeRounds([ROUND])]) {
      assert.equal(round!.format, "Video call");
      assert.equal(round!.difficulty, "hard");
      assert.deepEqual(round!.topics, ["Payments", "Queues"]);
      assert.deepEqual(round!.skills, ["System design"]);
      assert.equal(round!.advice, "Draw failure cases first.");
      assert.equal(round!.tips, "Ask about scale.");
      assert.deepEqual(round!.questions, [QUESTION]);
    }
  });

  it("save and read back unchanged", () => {
    const saved = normalizeRounds([ROUND]);
    assert.deepEqual(normalizeRounds(read(saved)), saved);
  });

  it("give a question without an id the same id on every read and on save", () => {
    const raw = [{ name: "A", questions: [{ question: "Why this company?" }] }];
    const first = read(raw)[0]!.questions![0]!.id;
    assert.match(first, /^q-[a-z0-9]+$/);
    assert.equal(read(raw)[0]!.questions![0]!.id, first);
    assert.equal(normalizeRounds(raw)[0]!.questions![0]!.id, first);
  });

  it("keep a stored id when the question text is edited", () => {
    const [round] = normalizeRounds([{ name: "A", questions: [{ ...QUESTION, question: "New wording" }] }]);
    assert.equal(round!.questions![0]!.id, "q-abc123");
  });

  it("never repeat an id inside a guide", () => {
    const rounds = normalizeRounds([
      { name: "A", questions: [{ question: "Same" }, { question: "Same" }] },
      { name: "B", questions: [{ question: "Same" }, { id: "../bad id", question: "Other" }] },
    ]);
    const ids = rounds.flatMap((round) => round.questions!.map((q) => q.id));
    assert.equal(new Set(ids).size, 4);
    for (const id of ids) assert.match(id, /^[a-z0-9_-]+$/i);
  });

  it("leave old guides as they were, and drop junk", () => {
    const old = { name: "R", description: "d", duration: "", when: "", asked: "q", answered: "a", mistakes: "" };
    assert.deepEqual(read([old]), [old]);
    const junk = [null, "x", { question: "  " }, { question: "Q", category: "nope", extra: 1 }];
    const [round] = read([{ name: "R", difficulty: "impossible", topics: "x", questions: junk }]);
    assert.equal(round!.difficulty, undefined);
    assert.equal(round!.topics, undefined);
    assert.deepEqual(Object.keys(round!.questions![0]!).sort(), ["category", "id", "question"]);
    assert.equal(round!.questions![0]!.category, "other");
  });

  it("refuse to save what would be cut", () => {
    const questions = Array.from({ length: 31 }, (_, i) => ({ question: `Q${i}` }));
    assert.ok(roundsProblem([{ name: "R", questions }]));
    assert.ok(roundsProblem([{ name: "R", questions: [{ question: "Q", answered: "x".repeat(10_001) }] }]));
    assert.ok(roundsProblem([{ name: "R", topics: Array.from({ length: 21 }, () => "t") }]));
    assert.ok(roundsProblem([{ name: "R", topics: ["t".repeat(121)] }]));
    assert.equal(roundsProblem([ROUND]), null);
  });

  it("count a round with only questions as filled", () => {
    const round = { name: "R", description: "", questions: [QUESTION] };
    assert.equal(roundsContentProblem(null, normalizeRounds([round])), null);
  });
});

const SECRETS = {
  description: "SECRET_DESCRIPTION",
  asked: "SECRET_ASKED",
  answered: "SECRET_ANSWERED",
  mistakes: "SECRET_MISTAKES",
  duration: "SECRET_DURATION",
  when: "SECRET_WHEN",
  format: "SECRET_FORMAT",
  advice: "SECRET_ADVICE",
  tips: "SECRET_TIPS",
  topics: ["SECRET_TOPIC"],
  skills: ["SECRET_SKILL"],
  questions: [{ question: "SECRET_QUESTION", answered: "SECRET_MY_ANSWER", code: "SECRET_CODE" }],
};

const paid = {
  rounds_data: normalizeRounds([{ name: "Phone screen", ...SECRETS }]),
  questions_html: "<p>SECRET_QUESTIONS_HTML</p>",
  tips_html: "<p>SECRET_TIPS_HTML</p>",
};

describe("locked guides", () => {
  it("describe what you get with names and counts only", () => {
    const locked = buildLockedContents(paid);
    assert.doesNotMatch(JSON.stringify(locked), /SECRET/);
    assert.equal(locked.questionCount, 1);
    assert.equal(locked.rounds[0]!.name, "Phone screen");
    assert.equal(locked.rounds[0]!.questionCount, 1);
    assert.ok(locked.sections.includes("How I answered"));
    assert.ok(locked.sections.includes("Preparation advice"));
  });

  it("hold no paid field anywhere in the response", () => {
    const experience = mapVaultExperienceRow({ id: "g", price_inr: 299, ...paid });
    const locked = buildGuideAccess(experience, false);
    assert.doesNotMatch(JSON.stringify(locked), /SECRET/);
    assert.equal(locked.content, null);
    assert.equal(locked.full_content, "");
    assert.match(JSON.stringify(buildGuideAccess(experience, true).content), /SECRET_MY_ANSWER/);
  });

  it("clean editor HTML in an open guide", () => {
    const experience = mapVaultExperienceRow({
      id: "g",
      rounds_data: [{ name: "R", description: "<p>Hi<script>alert(1)</script></p>" }],
      tips_html: "<img src=x onerror=alert(1)>",
    });
    assert.doesNotMatch(JSON.stringify(buildGuideAccess(experience, true).content), /<script|onerror/);
  });

  it("keep paid fields out of the automatic preview", () => {
    const preview = buildAutoPreview({ ...paid, questions_html: "", tips_html: "" });
    assert.doesNotMatch(preview, /SECRET_(MY_ANSWER|CODE|QUESTION|ADVICE|TIPS|ANSWERED|MISTAKES)/);
  });

  it("give the full text, with questions, once unlocked", () => {
    const html = buildFullContent(paid);
    for (const secret of ["SECRET_QUESTION", "SECRET_MY_ANSWER", "SECRET_ADVICE", "SECRET_TIPS"]) {
      assert.ok(html.includes(secret), secret);
    }
  });

  it("gather the overview from what the contributor wrote, and nothing else", () => {
    const overview = buildGuideOverview(normalizeRounds([ROUND, { name: "HR", topics: ["payments"] }]));
    assert.deepEqual(overview.skills, ["System design", "Reliability"]);
    assert.deepEqual(overview.topics, ["Payments", "Queues"]);
    assert.deepEqual(overview.advice, [{ round: "System design", text: "Draw failure cases first." }]);
  });
});

describe("code in plain text", () => {
  it("is split from the words around it", () => {
    assert.deepEqual(splitCodeBlocks("Use a key:\n```js\n  seen(key)\n```\nThen retry."), [
      { code: false, value: "Use a key:" },
      { code: true, value: "  seen(key)" },
      { code: false, value: "Then retry." },
    ]);
    assert.deepEqual(splitCodeBlocks("No code here"), [{ code: false, value: "No code here" }]);
  });
});
