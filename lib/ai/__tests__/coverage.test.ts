/** Guards that every AI call is tracked and every AI route that used to be open is now gated. */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (name === "node_modules" || name === "__tests__" || name === ".next") return [];
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(name) ? [full] : [];
  });
}

describe("AI call coverage", () => {
  it("no code calls Groq chat completions except the tracking wrapper", () => {
    const offenders = ["lib", "app", "components"]
      .flatMap((dir) => sourceFiles(join(root, dir)))
      .filter((file) => /chat\.completions\.create/.test(readFileSync(file, "utf8")))
      .map((file) => relative(root, file).replace(/\\/g, "/"));
    assert.deepEqual(offenders, ["lib/ai/track.ts"]);
  });

  const gated: [string, string][] = [
    ["app/api/ats-score/route.ts", "ats_score"],
    ["app/api/v2/ats-score/route.ts", "ats_score"],
    ["app/api/parse-resume/route.ts", "resume_parse"],
    ["app/api/v2/parse-resume/route.ts", "resume_parse"],
    ["app/api/resume/analyze/route.ts", "resume_analysis"],
    ["app/api/talent-intelligence/analyze/route.ts", "talent_intelligence"],
  ];
  for (const [file, feature] of gated) {
    it(`${file} is gated on ${feature} before doing AI work`, () => {
      const source = readFileSync(join(root, file), "utf8");
      assert.match(source, new RegExp(`gateAiFeature\\([^)]*"${feature}"`));
      assert.match(source, /aiLimitResponse\(/);
      assert.match(source, /aiBurstGuard\(/);
    });
  }
});
