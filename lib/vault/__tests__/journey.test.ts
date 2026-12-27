/**
 * One pass through Interview Vault: browse, a locked guide, the open guide, practise, contribute.
 * Pages are rendered and checked with axe; the database and the AI are stand-ins.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import axe from "axe-core";
import { JSDOM } from "jsdom";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { GuideBody } from "@/components/vault/guide/GuideBody";
import { GuideLocked } from "@/components/vault/guide/GuideLocked";
import VaultMarketplace from "@/components/vault/VaultMarketplace";
import VaultNav from "@/components/vault/VaultNav";
import { mapVaultExperienceRow, type VaultExperienceListItem } from "@/lib/vault";

import { handleAiFeedback } from "../ai-handle";
import { buildGuideAccess } from "../guide-content";
import { handlePrep } from "../prep-handle";
import { normalizeRounds, roundsContentProblem, roundsProblem } from "../studio";

const SECRET = "SECRET-PAID-ANSWER";
const USER = "11111111-1111-4111-8111-111111111111";
const GUIDE = "44444444-4444-4444-8444-444444444444";

const draft = [
  {
    name: "System design",
    description: "A whiteboard session about a payments service.",
    questions: [{ id: "q-abc123", question: "How do you charge once?", category: "technical", answered: SECRET }],
  },
];

const experience = mapVaultExperienceRow({
  id: GUIDE,
  company: "Acme",
  role: "Backend engineer",
  price_inr: 499,
  rounds_data: normalizeRounds(draft),
  questions_html: `<p>${SECRET}</p>`,
  tips_html: `<p>${SECRET}</p>`,
});

async function accessible(element: ReactElement, path = "/interview-vault") {
  const html = renderToStaticMarkup(
    createElement(
      AppRouterContext.Provider,
      { value: {} as never },
      createElement(PathnameContext.Provider, { value: path }, element),
    ),
  );
  const dom = new JSDOM(`<!DOCTYPE html><html lang="en"><head><title>WorkGraph</title></head><body><main>${html}</main></body></html>`);
  const { violations } = await axe.run(dom.window.document.documentElement, {
    resultTypes: ["violations"],
    rules: { "color-contrast": { enabled: false }, region: { enabled: false } },
  });
  assert.deepEqual(
    violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id),
    [],
  );
  return html;
}

const post = (url: string, method: string, body: unknown) =>
  new Request(`https://getworkgraph.com${url}`, {
    method,
    headers: { "Content-Type": "application/json", origin: "https://getworkgraph.com", host: "getworkgraph.com" },
    body: JSON.stringify(body),
  });

const tracked: string[] = [];
const track = async (event: string) => {
  tracked.push(event);
  return { ok: true as const };
};

describe("Interview Vault journey", () => {
  it("browse: four sections and a list of guides without paid text", async () => {
    const nav = await accessible(createElement(VaultNav, { showPrep: true, showQuestions: true }));
    for (const label of ["Discover", "My preparation", "Questions", "Contribute"]) assert.match(nav, new RegExp(label));
    const item = { ...experience, preview: "Three rounds.", avg_rating: null, sales_count: 0 } as unknown as VaultExperienceListItem;
    const list = await accessible(
      createElement(VaultMarketplace, {
        experiences: [buildGuideAccess(experience, false).experience as unknown as VaultExperienceListItem].map((e) => ({ ...item, ...e })),
        total: 1,
        page: 1,
        pageSize: 24,
        filters: {},
        facets: { total: 1, interviewRounds: [], roundCounts: [] },
      }),
    );
    assert.match(list, /Acme/);
    assert.doesNotMatch(list, new RegExp(SECRET));
  });

  it("locked guide: says what is inside and carries none of it", async () => {
    const access = buildGuideAccess(experience, false);
    assert.doesNotMatch(JSON.stringify(access), new RegExp(SECRET));
    const html = await accessible(
      createElement(GuideLocked, {
        experience: { id: GUIDE, company: "Acme", role: "Backend engineer", price_inr: 499 },
        contents: access.contents,
        lastConfirmed: "Confirmed December 2026",
        opening: "",
        resourceCount: 0,
        buyingOpen: true,
        isLoggedIn: true,
      }),
    );
    assert.match(html, /What you get/);
    assert.match(html, /1 question/);
    assert.doesNotMatch(html, new RegExp(SECRET));
  });

  it("read: the open guide shows the contributor's questions and answers", async () => {
    const { content } = buildGuideAccess(experience, true);
    const html = await accessible(createElement(GuideBody, { content: content!, resources: [] }), `/interview-vault/${GUIDE}`);
    assert.match(html, /How do you charge once\?/);
    assert.match(html, new RegExp(SECRET));
    assert.match(html, /Reported by the contributor/);
  });

  it("practise: an open question takes feedback and a mark; a locked one takes neither", async () => {
    let calls = 0;
    const ai = {
      source: async () => ({ state: "locked" as const }),
      entitlement: async () => ({ allowed: true, used: 0, limit: 2, resetsAt: null, tier: "free" as const, reason: "ok" as const }),
      dailyCalls: async () => "ok" as const,
      reserve: async () => "use-1",
      release: async () => {},
      complete: async () => {
        calls += 1;
        return JSON.stringify({ summary: "Good.", points: [{ point: "Idempotency key", covered: true }] });
      },
      record: async () => {},
      pool: async () => [],
      createSession: async () => "s",
      session: async () => null,
      answers: async () => [],
      claim: async () => true,
      finish: async () => {},
      unclaim: async () => {},
    };
    const target = { kind: "guide", experienceId: GUIDE, questionId: "q-abc123" };
    const answer = "I would use an idempotency key stored with the order.";
    const deps = { getUser: async () => ({ id: USER }), enabled: async () => true, track };

    const locked = await handleAiFeedback(post("/api/vault/ai/feedback", "POST", { target, answer }), { ...deps, ai });
    assert.equal(locked.status, 403);
    assert.equal(calls, 0);

    const open = { state: "open" as const, grounding: { question: "How?", topic: "Payments", sections: [], checklist: [] } };
    const read = await handleAiFeedback(post("/api/vault/ai/feedback", "POST", { target, answer }), {
      ...deps,
      ai: { ...ai, source: async () => open },
    });
    assert.equal(read.status, 200);
    assert.deepEqual(tracked, ["vault_question_practised"]);

    const saved: unknown[] = [];
    const store = { save: async (...args: unknown[]) => void saved.push(args), clear: async () => {} };
    const mark = { ...target, status: "done" };
    const refused = await handlePrep(post("/api/vault/prep", "PUT", mark), { ...deps, store, canOpen: async () => false });
    assert.equal(refused.status, 403);
    const done = await handlePrep(post("/api/vault/prep", "PUT", mark), { ...deps, store, canOpen: async () => true });
    assert.equal(done.status, 200);
    assert.equal(saved.length, 1);
    assert.deepEqual(tracked, ["vault_question_practised", "vault_question_done"]);
  });

  it("contribute: an empty draft is refused and a filled round is kept", () => {
    assert.ok(roundsContentProblem("full_guide", normalizeRounds([])));
    const rounds = normalizeRounds(draft);
    assert.equal(roundsProblem(rounds), null);
    assert.equal(rounds[0]!.questions![0]!.answered, SECRET);
  });
});
