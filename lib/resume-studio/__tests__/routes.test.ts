import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

const ROUTES = [
  "app/api/resume-documents/route.ts",
  "app/api/resume-documents/base/route.ts",
  "app/api/resume-documents/[id]/route.ts",
];

describe("resume document routes stay session scoped", () => {
  for (const path of ROUTES) {
    it(`${path} takes the user from the session, never from the request`, () => {
      const source = read(path);
      assert.match(source, /resolveAuthenticatedUserId\(await getSessionUser\(request\)\)/);
      assert.doesNotMatch(source, /searchParams/);
      assert.doesNotMatch(source, /user_id/);
      assert.doesNotMatch(source, /headers\.get\(["']x-user/i);
    });

    it(`${path} is dynamic, uses the node runtime, and answers through the no-store responder`, () => {
      const source = read(path);
      assert.match(source, /export const dynamic = "force-dynamic"/);
      assert.match(source, /export const runtime = "nodejs"/);
      assert.match(source, /respond\(/);
    });
  }

  it("the responder marks every response no-store", () => {
    assert.match(read("lib/resume-studio/server.ts"), /"Cache-Control": "no-store"/);
  });

  it("PUT checks sign-in before it reads a body and limits the body size", () => {
    const source = read("app/api/resume-documents/[id]/route.ts");
    const put = source.slice(source.indexOf("export async function PUT"));
    assert.ok(put.indexOf("if (!userId)") !== -1, "PUT checks userId");
    assert.ok(put.indexOf("if (!userId)") < put.indexOf("readLimitedJson("), "sign-in before body read");
    assert.match(put, /readLimitedJson\(request, RESUME_BODY_LIMIT_BYTES\)/);
  });

  it("has no delete route in this phase", () => {
    for (const path of ROUTES) {
      assert.doesNotMatch(read(path), /export async function DELETE/);
    }
  });

  it("base creation is a POST, so a page load does not write", () => {
    const source = read("app/api/resume-documents/base/route.ts");
    assert.match(source, /export async function POST/);
    assert.doesNotMatch(source, /export async function GET/);
  });
});
