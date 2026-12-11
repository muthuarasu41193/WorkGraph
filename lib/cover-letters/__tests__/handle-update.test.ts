import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";

import { defaultHeader } from "../document";
import { handleCoverLetterUpdate } from "../handle-update";

const USER = "11111111-1111-4111-8111-111111111111";
const LETTER = "33333333-3333-4333-8333-333333333333";

type Call = { values?: Record<string, unknown>; filters: Record<string, unknown> };

function client(result: { data: unknown; error: unknown }, call: Call): SupabaseClient {
  const chain = {
    update(values: Record<string, unknown>) {
      call.values = values;
      return chain;
    },
    eq(column: string, value: unknown) {
      call.filters[column] = value;
      return chain;
    },
    select: () => chain,
    maybeSingle: async () => result,
  };
  return { from: () => chain } as unknown as SupabaseClient;
}

const body = {
  letter: "Dear team,\n\nHello.",
  templateId: "margin",
  header: defaultHeader({ name: "Ada Park" }, "Acme", new Date(2026, 11, 11)),
  user_id: "attacker",
};

function request(payload: unknown) {
  return new Request(`http://localhost/api/cover-letters/${LETTER}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
}

describe("saved cover letter update", () => {
  it("updates only the session owner's letter with the allowed fields", async () => {
    const call: Call = { filters: {} };
    const response = await handleCoverLetterUpdate(request(body), LETTER, async () => ({
      ok: true,
      userId: USER,
      supabase: client({ data: { id: LETTER }, error: null }, call),
    }));

    assert.equal(response.status, 200);
    assert.deepEqual(call.filters, { id: LETTER, user_id: USER });
    assert.deepEqual(Object.keys(call.values ?? {}).sort(), ["generated_letter", "header", "template_id", "updated_at"]);
    assert.equal(call.values?.template_id, "margin");
  });

  it("returns 404 for a letter that is not theirs", async () => {
    const response = await handleCoverLetterUpdate(request(body), LETTER, async () => ({
      ok: true,
      userId: USER,
      supabase: client({ data: null, error: null }, { filters: {} }),
    }));
    assert.equal(response.status, 404);
  });

  it("says so when the editing migration has not been run", async () => {
    for (const code of ["PGRST204", "42501"]) {
      const response = await handleCoverLetterUpdate(request(body), LETTER, async () => ({
        ok: true,
        userId: USER,
        supabase: client({ data: null, error: { code, message: "no column" } }, { filters: {} }),
      }));
      assert.equal(response.status, 503);
      assert.match(((await response.json()) as { error: string }).error, /cannot be stored yet/);
    }
  });

  it("rejects bad input and a bad id before touching the database", async () => {
    let sessions = 0;
    const session = async () => {
      sessions += 1;
      return { ok: false as const, response: NextResponse.json({}, { status: 401 }) };
    };
    for (const [payload, id] of [
      [{ ...body, letter: "  " }, LETTER],
      [{ ...body, templateId: "nope" }, LETTER],
      [{ ...body, header: { ...body.header, ink: "pink" } }, LETTER],
      [body, "not-a-uuid"],
    ] as const) {
      const response = await handleCoverLetterUpdate(request(payload), id, session);
      assert.equal(response.status, 400);
    }
    assert.equal(sessions, 0);
  });

  it("requires a session", async () => {
    const response = await handleCoverLetterUpdate(request(body), LETTER, async () => ({
      ok: false,
      response: NextResponse.json({}, { status: 401 }),
    }));
    assert.equal(response.status, 401);
  });
});
