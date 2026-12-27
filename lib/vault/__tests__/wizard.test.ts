import assert from "node:assert/strict";
import { describe, it } from "node:test";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";

import { mapVaultExperienceRow } from "../../vault";
import { isBlankDraft, roundHasContent } from "../form-controls";
import { publishProblems, type PublishGuide } from "../required-fields";
import { normalizeRounds, roundsContentProblem, roundsGaps } from "../studio";
import { checkStudioRules, type StudioRuleReads } from "../studio-rules";
import { buildSteps, isDraftStep, requiredProgress, stepFromStored, storedStep } from "../wizard";

// The components are compiled with the classic JSX runtime under tsx.
(globalThis as { React?: typeof React }).React = React;

const ANSWERED = { id: "q-aaaa", question: "Why this role?", category: "behavioural", answered: "I said why." };
const blankRound = { name: "Round 1", description: "", duration: "" };

describe("draft questions", () => {
  it("keeps a half written question, so a draft resumes as it was left", () => {
    const [round] = normalizeRounds([
      { name: "R", questions: [{ id: "q-half", question: "", category: "", answered: "Typed first" }] },
    ]);
    assert.deepEqual(round!.questions, [{ id: "q-half", question: "", category: "", answered: "Typed first" }]);
  });

  it("drops a question nobody typed in", () => {
    const [round] = normalizeRounds([{ name: "R", questions: [{ id: "q-none", question: " ", category: "" }] }]);
    assert.equal(round!.questions, undefined);
  });

  it("never chooses a category for the contributor", () => {
    const [round] = mapVaultExperienceRow({ id: "g", rounds_data: [{ questions: [{ question: "Q" }] }] }).rounds_data;
    assert.equal(round!.questions![0]!.category, "");
  });

  it("does not count an untouched question as content", () => {
    const rounds = [{ ...blankRound, questions: [{ id: "q-new1", question: "", category: "" as const }] }];
    assert.equal(roundHasContent(rounds[0]!), false);
    assert.equal(isBlankDraft({ texts: [""], rounds }), true);
  });
});

describe("what a round still needs", () => {
  it("names each part a question is missing, and where it is", () => {
    const gaps = roundsGaps(null, [
      { ...blankRound, questions: [ANSWERED as never, { id: "q-bbbb", question: "Second", category: "" }] },
    ]);
    assert.deepEqual(gaps, [
      {
        message: "Round 1, question 2: add the category and how you answered.",
        round: 0,
        at: "q-bbbb-category",
        missing: 2,
      },
    ]);
  });

  it("passes a round with a complete question and nothing else", () => {
    assert.deepEqual(roundsGaps(null, [{ ...blankRound, questions: [ANSWERED as never] }]), []);
  });

  it("ignores a question nobody typed in", () => {
    const rounds = [{ ...blankRound, description: "A call.", questions: [{ id: "q-new1", question: "", category: "" as const }] }];
    assert.equal(roundsContentProblem(null, rounds), null);
  });

  it("points an empty round at its own fields", () => {
    const [gap] = roundsGaps(null, [{ ...blankRound, name: "" }]);
    assert.equal(gap!.at, "round-0-name");
    assert.equal(gap!.missing, 2);
  });

  it("lists every round problem for the form", () => {
    const problems = publishProblems(guide([blankRound, blankRound]), { studioReady: true, factsReady: true });
    assert.equal(problems.filter((problem) => problem.field === "rounds").length, 2);
  });
});

function guide(rounds: PublishGuide["rounds"]): PublishGuide {
  return {
    guideType: "full_guide",
    company: "Acme",
    role: "Engineer",
    interviewDate: "2026-11",
    result: "offer",
    difficulty: "medium",
    experienceYears: 2,
    interviewMode: "online",
    city: "Pune",
    skills: ["SQL"],
    summary: "Two rounds for an engineer role, what each panel asked, how I answered and what I would change.",
    rounds,
    priceProblem: null,
    agreed: true,
  };
}

describe("completeness", () => {
  const options = { studioReady: true, factsReady: true, price: true, agreement: true };

  it("is full when nothing is missing", () => {
    const rounds = [{ ...blankRound, questions: [ANSWERED as never] }, { ...blankRound, description: "Panel." }];
    const progress = requiredProgress(publishProblems(guide(rounds), options), rounds, options);
    assert.equal(progress.done, progress.total);
    assert.equal(progress.percent, 100);
  });

  it("counts the three parts of each question", () => {
    const rounds = [
      { ...blankRound, questions: [{ id: "q-bbbb", question: "Q", category: "" as const }] },
      { ...blankRound, description: "Panel." },
    ];
    const progress = requiredProgress(publishProblems(guide(rounds), options), rounds, options);
    assert.equal(progress.total - progress.done, 2);
  });

  it("leaves out fields the database cannot hold yet", () => {
    const rounds = [{ ...blankRound, description: "Call." }];
    const all = requiredProgress([], rounds, options);
    const fewer = requiredProgress([], rounds, { ...options, factsReady: false, studioReady: false });
    assert.equal(all.total - fewer.total, 4);
  });
});

describe("wizard steps", () => {
  it("has a step for each round", () => {
    assert.deepEqual(
      buildSteps(2).map((step) => step.label),
      ["Company", "Role", "Round 1", "Round 2", "More questions", "Prep plan", "Preview and price"],
    );
  });

  it("opens drafts saved by the old six step form on the same section", () => {
    const label = (stored: number) => buildSteps(2)[stepFromStored(stored, 2)]!.label;
    assert.deepEqual(
      [0, 1, 2, 3, 4, 5].map(label),
      ["Company", "Role", "Round 1", "More questions", "Prep plan", "Preview and price"],
    );
  });

  it("comes back to the same round", () => {
    for (let index = 0; index < buildSteps(3).length; index += 1) {
      assert.equal(stepFromStored(storedStep(buildSteps(3)[index]!), 3), index);
    }
  });

  it("copes with a removed round and a nonsense value", () => {
    assert.equal(buildSteps(1)[stepFromStored(104, 1)]!.label, "Round 1");
    assert.equal(stepFromStored(-3, 1), 0);
    assert.equal(stepFromStored(99, 1), 0);
  });

  it("accepts only step numbers the form writes", () => {
    for (const value of [0, 5, 101, 119]) assert.equal(isDraftStep(value), true, String(value));
    for (const value of [-1, 6, 120, 1.5, "2", null]) assert.equal(isDraftStep(value), false, String(value));
  });
});

describe("server check on a guide that has been on sale", () => {
  const reads: StudioRuleReads = {
    studio: async () => ({ ready: false }),
    proven: async () => false,
    storedRounds: async () => [],
  };
  const stored = { price_inr: 299, company: "Acme", role: "Engineer", status: "published" };

  it("refuses a question without its category or answer", async () => {
    const result = await checkStudioRules(
      { rounds_data: [{ ...blankRound, questions: [{ id: "q-bbbb", question: "Q", category: "" }] }] },
      stored,
      reads,
    );
    assert.equal(result.ok, false);
  });

  it("accepts complete questions", async () => {
    const result = await checkStudioRules(
      { rounds_data: [{ ...blankRound, questions: [ANSWERED as never] }] },
      stored,
      reads,
    );
    assert.equal(result.ok, true);
  });
});

async function renderForm(draft: Record<string, unknown>) {
  const { default: VaultSellForm } = await import("../../../components/vault/VaultSellForm");
  const form = createElement(VaultSellForm, {
    initialDraft: { id: "g1", company: "Acme", role: "Engineer", skills: [], price_inr: 299, ...draft },
    listing: "draft",
    studio: { ready: true, guideType: "full_guide", summary: "", proven: false, proofread: false, payoutsOpen: false },
    facts: { ready: false },
  } as never);
  return renderToStaticMarkup(createElement(AppRouterContext.Provider, { value: {} as never }, form));
}

describe("sell form", () => {
  it("resumes on the round that was left, with its questions", async () => {
    const html = await renderForm({
      draft_step: 101,
      rounds_data: [
        { ...blankRound, description: "First call." },
        { ...blankRound, name: "Panel", questions: [ANSWERED] },
      ],
    });
    assert.ok(html.includes('id="q-aaaa-question"'));
    assert.ok(html.includes("I said why."));
    assert.ok(!html.includes("First call."));
    assert.match(html, /required items done/);
  });

  it("shows what an old draft held at round level", async () => {
    const html = await renderForm({
      draft_step: 2,
      rounds_data: [{ ...blankRound, asked: "OLD-ASKED", answered: "OLD-ANSWERED", mistakes: "OLD-MISTAKES" }],
    });
    for (const text of ["OLD-ASKED", "OLD-ANSWERED", "OLD-MISTAKES"]) assert.ok(html.includes(text), text);
  });

  it("asks a new contributor for questions, not for the old round boxes", async () => {
    const html = await renderForm({ draft_step: 2, rounds_data: [blankRound] });
    assert.ok(html.includes("Add a question"));
    assert.ok(!html.includes('id="round-0-asked"'));
  });
});
