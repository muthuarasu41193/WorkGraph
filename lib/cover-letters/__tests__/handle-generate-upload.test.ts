import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";

import { handleCoverLetterGenerate, type CoverLetterGenerateDependencies } from "../handle-generate";

const USER = "11111111-1111-4111-8111-111111111111";
const RESUME = "Ada Park\nada@example.com\n(555) 010-0000\nBuilt billing APIs in TypeScript for six years.";

function upload(file: File | null) {
  const form = new FormData();
  form.append("jobTitle", "Engineer");
  form.append("company", "Acme");
  form.append("jobDescription", "Build APIs.");
  if (file) form.append("resume", file);
  return new Request("http://localhost/api/cover-letters/generate", { method: "POST", body: form });
}

const pdf = (size = 20) => new File([new Uint8Array(size)], "resume.pdf", { type: "application/pdf" });

function deps(overrides: Partial<CoverLetterGenerateDependencies> = {}) {
  const seen: { resumeText?: string; recorded: number; extracted: number } = { recorded: 0, extracted: 0 };
  const all: Partial<CoverLetterGenerateDependencies> = {
    requireSession: async () => ({ ok: true, userId: USER, supabase: {} as SupabaseClient }),
    loadResumeText: async () => {
      throw new Error("the saved resume must not be read for an upload");
    },
    extractResume: async () => {
      seen.extracted += 1;
      return RESUME;
    },
    generate: async (params) => {
      seen.resumeText = params.resumeText;
      return { letter: "Dear team,", warnings: [] };
    },
    canUseFeature: async () => ({ allowed: true, used: 0, limit: 3, resetsAt: null, tier: "free", reason: "ok" }),
    record: async () => {
      seen.recorded += 1;
    },
    ...overrides,
  };
  return { all, seen };
}

describe("cover letter from an uploaded resume", () => {
  it("writes from the file, counts one use and returns the sender details", async () => {
    const { all, seen } = deps();
    const response = await handleCoverLetterGenerate(upload(pdf()), all);
    assert.equal(response.status, 200);
    assert.equal(seen.resumeText, RESUME);
    assert.equal(seen.recorded, 1);
    const body = (await response.json()) as { letter: string; contact: Record<string, string> };
    assert.equal(body.letter, "Dear team,");
    assert.equal(body.contact.name, "Ada Park");
    assert.equal(body.contact.email, "ada@example.com");
  });

  it("rejects a missing file and a wrong file type", async () => {
    for (const file of [null, new File(["hello"], "resume.exe", { type: "application/octet-stream" })]) {
      const { all, seen } = deps();
      const response = await handleCoverLetterGenerate(upload(file), all);
      assert.equal(response.status, 400);
      assert.equal(seen.extracted, 0);
    }
  });

  it("does not read the file when the monthly limit is used up", async () => {
    const { all, seen } = deps({
      canUseFeature: async () => ({ allowed: false, used: 3, limit: 3, resetsAt: null, tier: "free", reason: "limit_reached" }),
    });
    const response = await handleCoverLetterGenerate(upload(pdf()), all);
    assert.equal(response.status, 402);
    assert.equal(seen.extracted, 0);
  });

  it("requires a session before reading the file", async () => {
    const { NextResponse } = await import("next/server");
    const { all, seen } = deps({
      requireSession: async () => ({ ok: false, response: NextResponse.json({}, { status: 401 }) }),
    });
    const response = await handleCoverLetterGenerate(upload(pdf()), all);
    assert.equal(response.status, 401);
    assert.equal(seen.extracted, 0);
  });
});
