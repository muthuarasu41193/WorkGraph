import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { handleTailoringRequest, type TailoringDependencies } from "../handle.ts";
import { runEvidenceTailoring, type RunTailoringParams } from "../service.ts";
import { emptyResumeDocument, type ResumeDocument } from "../../resume-studio/schema.ts";

const USER = "11111111-1111-4111-8111-111111111111";
const DOC_ID = "33333333-3333-4333-8333-333333333333";
const JOB_ID = "ext-job-42";

function request(body: unknown) {
  return new Request("http://localhost/api/tailoring", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function document(): ResumeDocument {
  return {
    ...emptyResumeDocument(),
    sections: [
      {
        id: "s-exp",
        type: "experience",
        title: "Experience",
        hidden: false,
        items: [
          {
            id: "i-1",
            heading: "Engineer",
            subheading: "Acme",
            start: "2022",
            end: "2024",
            current: false,
            bullets: [{ id: "bullet-uuid-1", text: "Built billing APIs in Python that handled 2M requests per day." }],
            tags: ["Python"],
          },
        ],
      },
    ],
  };
}

const goodModelJson = JSON.stringify({
  suggestions: [
    {
      sourceId: "L1",
      rewrite: "Built billing APIs in Python that handled 2M requests per day.",
      jobRequirement: "Python APIs",
    },
    { sourceId: "L9", rewrite: "Led a team of 40 engineers at Google.", jobRequirement: "Leadership" },
  ],
  gaps: [{ requirement: "Kubernetes", tip: "Add only if true: mention Kubernetes if you have run clusters." }],
});

type Spy = { ran: RunTailoringParams[]; recorded: number; resumeLoads: number; docLoads: string[] };

function deps(overrides: Partial<TailoringDependencies> = {}): { deps: Partial<TailoringDependencies>; spy: Spy } {
  const spy: Spy = { ran: [], recorded: 0, resumeLoads: 0, docLoads: [] };
  return {
    spy,
    deps: {
      requireSession: async () => ({ ok: true, userId: USER, supabase: {} as never }),
      loadResume: async () => {
        spy.resumeLoads += 1;
        return { ok: true, resumeText: "profile text that must not be used", skills: [] };
      },
      loadDocument: async (_session, id) => {
        spy.docLoads.push(id);
        return { ok: true, document: document() };
      },
      loadJob: async () => ({
        ok: true,
        jobId: JOB_ID,
        title: "Backend Engineer",
        company: "Acme",
        description: "Requirements:\n- Python\n- APIs\n- Kubernetes",
      }),
      canUseFeature: async () => ({ allowed: true, used: 0, limit: -1, resetsAt: null, tier: "premium", reason: "ok" }),
      run: async (params) => {
        spy.ran.push(params);
        return runEvidenceTailoring({ ...params, complete: async () => goodModelJson });
      },
      record: async () => {
        spy.recorded += 1;
      },
      ...overrides,
    },
  };
}

describe("POST /api/tailoring with a documentId", () => {
  it("tailors the document's bullets, never the profile text, and names the bullet to change", async () => {
    const { deps: d, spy } = deps();
    const response = await handleTailoringRequest(request({ jobId: JOB_ID, documentId: DOC_ID }), d);
    assert.equal(response.status, 200);
    assert.equal(spy.resumeLoads, 0);
    assert.deepEqual(spy.docLoads, [DOC_ID]);
    assert.equal(spy.ran[0].source?.lines[0].text.startsWith("Built billing APIs"), true);
    const body = await response.json();
    assert.equal(body.suggestions.length, 1);
    assert.equal(body.suggestions[0].bulletId, "bullet-uuid-1");
    assert.equal(body.suggestions[0].sourceId, "L1");
  });

  it("drops a suggestion that cites a line the resume does not have", async () => {
    const { deps: d } = deps();
    const body = await (await handleTailoringRequest(request({ jobId: JOB_ID, documentId: DOC_ID }), d)).json();
    assert.equal(body.rejectedCount, 1);
    assert.equal(
      body.suggestions.some((item: { rewrite: string }) => item.rewrite.includes("Google")),
      false,
    );
  });

  it("answers 404 for a document the session user does not own, without a model call", async () => {
    const { deps: d, spy } = deps({
      loadDocument: async () => ({ ok: false, status: 404, error: "We could not find that resume." }),
    });
    const response = await handleTailoringRequest(request({ jobId: JOB_ID, documentId: DOC_ID }), d);
    assert.equal(response.status, 404);
    assert.equal(spy.ran.length, 0);
    assert.equal(spy.recorded, 0);
  });

  it("refuses a resume with no printed bullets before any model call or charge", async () => {
    const { deps: d, spy } = deps({
      loadDocument: async () => ({ ok: true, document: emptyResumeDocument() }),
    });
    const response = await handleTailoringRequest(request({ jobId: JOB_ID, documentId: DOC_ID }), d);
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error, "Add some bullet points to this resume first.");
    assert.equal(spy.ran.length, 0);
    assert.equal(spy.recorded, 0);
  });

  it("refuses a job with no description before any model call or charge", async () => {
    const empty = {
      loadJob: async () => ({ ok: true as const, jobId: JOB_ID, title: "Engineer", company: "Acme", description: "  " }),
    };
    for (const body of [{ jobId: JOB_ID, documentId: DOC_ID }, { jobId: JOB_ID }]) {
      const { deps: d, spy } = deps(empty);
      const response = await handleTailoringRequest(request(body), d);
      assert.equal(response.status, 400);
      assert.equal(spy.ran.length, 0);
      assert.equal(spy.recorded, 0);
    }
  });

  it("refuses a documentId that is not a uuid", async () => {
    const { deps: d, spy } = deps();
    const response = await handleTailoringRequest(request({ jobId: JOB_ID, documentId: "../../etc" }), d);
    assert.equal(response.status, 400);
    assert.equal(spy.docLoads.length, 0);
  });

  it("charges usage once after a successful run", async () => {
    const { deps: d, spy } = deps();
    await handleTailoringRequest(request({ jobId: JOB_ID, documentId: DOC_ID }), d);
    assert.equal(spy.recorded, 1);
  });

  it("still serves the profile-text path when no documentId is sent", async () => {
    const { deps: d, spy } = deps();
    const response = await handleTailoringRequest(request({ jobId: JOB_ID }), d);
    assert.equal(response.status, 200);
    assert.equal(spy.resumeLoads, 1);
    assert.equal(spy.docLoads.length, 0);
    const body = await response.json();
    assert.equal(body.suggestions.every((item: { bulletId: unknown }) => item.bulletId === null), true);
  });
});
