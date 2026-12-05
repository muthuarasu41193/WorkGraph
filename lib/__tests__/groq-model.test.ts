import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";

import { generateCoverLetter } from "../cover-letters/service";
import { GROQ_MODEL } from "../groq";
import { extractStructuredResumeWithGroq } from "../resume-intelligence/groq-extract";
import { analyzeResumeWithGroq } from "../resume/groq-client";
import { runTalentIntelligencePrompt } from "../talent-intelligence/services/llm-runner";
import { runEvidenceTailoring } from "../tailoring/service";

const RETIRED_MODEL = "llama-3.3-70b-versatile";
const realFetch = globalThis.fetch;
const realKey = process.env.GROQ_API_KEY;
let sent: Record<string, unknown>[] = [];

before(() => {
  process.env.GROQ_API_KEY = "test-key";
  globalThis.fetch = (async (_url: unknown, init?: { body?: unknown }) => {
    sent.push(JSON.parse(String(init?.body)));
    return new Response(
      JSON.stringify({ choices: [{ message: { role: "assistant", content: "{}" } }] }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;
});

after(() => {
  globalThis.fetch = realFetch;
  if (realKey === undefined) delete process.env.GROQ_API_KEY;
  else process.env.GROQ_API_KEY = realKey;
});

const calls: Record<string, () => Promise<unknown>> = {
  "cover letter": () =>
    generateCoverLetter({
      jobTitle: "Electrician",
      company: "Northwind",
      jobDescription: "Install and maintain wiring.",
      resumeText: "Electrician. Installed wiring in homes.",
    }),
  tailoring: () =>
    runEvidenceTailoring({
      jobTitle: "Electrician",
      company: "Northwind",
      jobDescription: "Install and maintain wiring.",
      resumeText: "Installed wiring in homes.",
    }),
  "resume analysis": () => analyzeResumeWithGroq({ resumeText: "Installed wiring." }),
  "resume extraction": () => extractStructuredResumeWithGroq("Installed wiring."),
  "talent intelligence": () =>
    runTalentIntelligencePrompt({ promptId: "test", system: "Return JSON.", user: "Hi" }),
};

for (const [name, call] of Object.entries(calls)) {
  test(`${name} requests the supported model with a reasoning-safe budget`, async () => {
    sent = [];
    // The stubbed reply is empty, so some features reject it. Only the request matters here.
    await call().catch(() => undefined);

    assert.ok(sent.length > 0, "no request was sent");
    const body = sent[0];
    assert.equal(body.model, "openai/gpt-oss-120b");
    assert.equal(body.reasoning_effort, "low");
    assert.equal(body.include_reasoning, false);
    assert.ok(Number(body.max_completion_tokens) >= 2000, "output budget too small for reasoning");
    assert.equal(body.max_tokens, undefined);
  });
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === "__tests__" || entry.name === "node_modules") return [];
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

test("no application code names the retired model", () => {
  assert.notEqual(GROQ_MODEL, RETIRED_MODEL);
  const offenders = ["app", "lib", "components"]
    .flatMap(sourceFiles)
    .filter((file) => readFileSync(file, "utf8").includes(RETIRED_MODEL));
  assert.deepEqual(offenders, []);
});

test("the ATS score route uses the shared completion settings", () => {
  // The route needs a signed-in session, so its request is checked at the source.
  const route = readFileSync(join("app", "api", "ats-score", "route.ts"), "utf8");
  assert.match(route, /groqCompletionSettings\(/);
});
