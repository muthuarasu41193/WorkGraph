import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NextResponse } from "next/server";

import { ModelOutputError } from "../complete.ts";
import { handleMatchRequest, type MatchDependencies } from "../handle.ts";
import type { MatchOutcome } from "../service.ts";
import type { MatchStore } from "../store.ts";
import { DISCLAIMER, type MatchBreakdown } from "../types.ts";
import type { Entitlement } from "../../subscription/entitlements.ts";
import { POSTING, resumeFixture } from "./fixtures.ts";

const USER = "11111111-1111-4111-8111-111111111111";
const DOC = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const RESETS = "2026-12-31T00:00:00.000Z";
const LONG_TEXT = `${POSTING} ${POSTING}`;

const REPORT: MatchBreakdown = {
  score: 91,
  label: "Strong fit",
  covered: 2,
  total: 2,
  biggestGap: null,
  groups: { skill: { score: 100, items: 1 } },
  items: [{ id: "i1", group: "skill", importance: "must", text: "SQL", keywords: [], level: "shown", evidence: ["b-sql"] }],
};

function request(body: unknown, headers: Record<string, string> = { "content-type": "application/json" }) {
  return new Request("http://localhost/api/match", {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function session(): Awaited<ReturnType<MatchDependencies["requireSession"]>> {
  return { ok: true, userId: USER, supabase: {} as never };
}

function limit(): Entitlement {
  return { allowed: false, used: 5, limit: 5, resetsAt: RESETS, tier: "free", reason: "limit_reached" };
}

function deps(overrides: Partial<MatchDependencies> = {}): Partial<MatchDependencies> {
  return {
    requireSession: async () => session(),
    rateLimit: () => ({ allowed: true, retryAfterSec: 0 }),
    run: async () => ({ kind: "ok", report: REPORT, cached: false }),
    ...overrides,
  };
}

async function status(outcome: MatchOutcome, extra: Partial<MatchDependencies> = {}) {
  const response = await handleMatchRequest(
    request({ documentId: DOC, jobText: LONG_TEXT }),
    deps({ run: async () => outcome, ...extra }),
  );
  return { response, body: await response.json() };
}

describe("POST /api/match", () => {
  it("returns 401 without a session and never reads the body", async () => {
    const req = request({ documentId: DOC, jobText: LONG_TEXT });
    const response = await handleMatchRequest(
      req,
      deps({
        requireSession: async () => ({
          ok: false,
          response: NextResponse.json({ error: "Not authenticated. Please sign in and try again." }, { status: 401 }),
        }),
      }),
    );
    assert.equal(response.status, 401);
    assert.equal(req.bodyUsed, false);
  });

  it("returns 415 for a body that is not JSON", async () => {
    const response = await handleMatchRequest(request("x", { "content-type": "text/plain" }), deps());
    assert.equal(response.status, 415);
  });

  it("returns 400 when both jobId and jobText are sent", async () => {
    const response = await handleMatchRequest(
      request({ documentId: DOC, jobId: "job-1", jobText: LONG_TEXT }),
      deps(),
    );
    assert.equal(response.status, 400);
  });

  it("returns 400 when neither jobId nor jobText is sent", async () => {
    const response = await handleMatchRequest(request({ documentId: DOC }), deps());
    assert.equal(response.status, 400);
  });

  it("returns 400 for pasted text under 80 characters and for a bad document id", async () => {
    assert.equal((await handleMatchRequest(request({ documentId: DOC, jobText: "too short" }), deps())).status, 400);
    assert.equal((await handleMatchRequest(request({ documentId: "nope", jobText: LONG_TEXT }), deps())).status, 400);
  });

  it("returns 400 for unknown keys, including userId and score", async () => {
    for (const extra of [{ userId: USER }, { score: 100 }]) {
      const response = await handleMatchRequest(request({ documentId: DOC, jobText: LONG_TEXT, ...extra }), deps());
      assert.equal(response.status, 400, JSON.stringify(extra));
    }
  });

  it("returns 429 with Retry-After and does not run", async () => {
    let ran = false;
    const response = await handleMatchRequest(
      request({ documentId: DOC, jobText: LONG_TEXT }),
      deps({
        rateLimit: (key) => {
          assert.equal(key, `match:${USER}`);
          return { allowed: false, retryAfterSec: 7 };
        },
        run: async () => {
          ran = true;
          return { kind: "ok", report: REPORT, cached: false };
        },
      }),
    );
    assert.equal(response.status, 429);
    assert.equal(response.headers.get("Retry-After"), "7");
    assert.equal(ran, false);
  });

  it("returns 404 when the job id is not in the catalog", async () => {
    let ran = false;
    const response = await handleMatchRequest(
      request({ documentId: DOC, jobId: "ghost" }),
      deps({
        loadJob: async () => ({ ok: false, status: 404, error: "Job not found." }),
        run: async () => {
          ran = true;
          return { kind: "not_found" };
        },
      }),
    );
    assert.equal(response.status, 404);
    assert.equal(ran, false);
  });

  it("sends a catalog job's description to the engine as a catalog posting", async () => {
    let seen: unknown;
    await handleMatchRequest(
      request({ documentId: DOC, jobId: "job-1" }),
      deps({
        loadJob: async () => ({ ok: true, jobId: "job-1", title: "Analyst", company: "Acme", description: POSTING }),
        run: async (input) => {
          seen = input;
          return { kind: "ok", report: REPORT, cached: false };
        },
      }),
    );
    assert.deepEqual(seen, { userId: USER, documentId: DOC, job: { kind: "catalog", jobId: "job-1", text: POSTING } });
  });

  it("returns 404 for another user's document id", async () => {
    const store: MatchStore = {
      loadResume: async (userId) => (userId === "someone-else" ? { doc: resumeFixture(), targetJobText: null } : null),
      getReport: async () => null,
      putReport: async () => "saved",
      getRequirementSet: async () => null,
      putRequirementSet: async () => undefined,
    };
    const response = await handleMatchRequest(
      request({ documentId: DOC, jobText: LONG_TEXT }),
      { requireSession: async () => session(), rateLimit: () => ({ allowed: true, retryAfterSec: 0 }), makeStore: () => store },
    );
    assert.equal(response.status, 404);
  });

  it("returns 402 with the same body shape as tailoring when the free cap is hit", async () => {
    const { response, body } = await status({ kind: "limit", entitlement: limit() });
    assert.equal(response.status, 402);
    assert.deepEqual(body, { error: "limit_reached", used: 5, limit: 5, resetsAt: RESETS, upgradeUrl: "/pricing" });
  });

  it("returns 503 when the entitlement could not be read", async () => {
    const { response } = await status({ kind: "limit", entitlement: { ...limit(), reason: "unavailable" } });
    assert.equal(response.status, 503);
  });

  it("returns 422 for a non-posting and for an empty resume", async () => {
    assert.equal((await status({ kind: "not_a_posting" })).response.status, 422);
    assert.equal((await status({ kind: "empty_resume" })).response.status, 422);
  });

  it("success carries the exact disclaimer and a privacy notice naming Groq", async () => {
    const { response, body } = await status({ kind: "ok", report: REPORT, cached: false });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.equal(body.ok, true);
    assert.equal(body.cached, false);
    assert.equal(body.report.score, 91);
    assert.equal(body.disclaimer, DISCLAIMER);
    assert.match(body.privacy, /Groq/);
  });

  it("a cache hit makes no model call and counts no use", async () => {
    let modelCalls = 0;
    let recorded = 0;
    const store: MatchStore = {
      loadResume: async () => ({ doc: resumeFixture(), targetJobText: null }),
      getReport: async () => ({ breakdown: REPORT }),
      putReport: async () => "saved",
      getRequirementSet: async () => null,
      putRequirementSet: async () => undefined,
    };
    const response = await handleMatchRequest(request({ documentId: DOC, jobText: LONG_TEXT }), {
      requireSession: async () => session(),
      rateLimit: () => ({ allowed: true, retryAfterSec: 0 }),
      makeStore: () => store,
      complete: async () => {
        modelCalls += 1;
        return "{}";
      },
      canUseFeature: async () => limit(),
      record: async () => {
        recorded += 1;
      },
    });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.cached, true);
    assert.equal(modelCalls, 0);
    assert.equal(recorded, 0);
  });

  it("returns 502 when the model output is unusable", async () => {
    const response = await handleMatchRequest(
      request({ documentId: DOC, jobText: LONG_TEXT }),
      deps({
        run: async () => {
          throw new ModelOutputError();
        },
      }),
    );
    assert.equal(response.status, 502);
  });

  it("logs no resume text, posting text or email when a request fails", async () => {
    const lines: string[] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => {
      lines.push(args.map(String).join(" "));
    };
    try {
      const response = await handleMatchRequest(
        request({ documentId: DOC, jobText: LONG_TEXT }),
        deps({
          run: async () => {
            throw new Error("boom asha@example.com Wrote SQL reports Data Analyst, Acme Finance");
          },
        }),
      );
      assert.equal(response.status, 500);
      assert.equal(JSON.stringify(await response.json()).includes("asha"), false);
    } finally {
      console.error = original;
    }
    const output = lines.join("\n");
    for (const secret of ["asha@example.com", "Wrote SQL", "Acme Finance", USER]) {
      assert.equal(output.includes(secret), false, secret);
    }
  });
});
