import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { handleUserAction } from "../user-actions.ts";
import { fakeStore, freshState, type FakeState } from "./helpers/fake-store.ts";

const FOUNDER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ADMIN = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const SUPPORT = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const USER = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const OTHER = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const NOW = new Date("2026-12-15T10:00:00Z");

function setup(): { state: FakeState; run: (role: "founder" | "admin" | "support", id: string, target: string, body: unknown) => ReturnType<typeof handleUserAction> } {
  const state = freshState();
  for (const id of [FOUNDER, ADMIN, SUPPORT, USER, OTHER]) state.users.add(id);
  state.roles.set(FOUNDER, "founder").set(ADMIN, "admin").set(SUPPORT, "support");
  const store = fakeStore(state);
  return { state, run: (role, id, target, body) => handleUserAction({ store, now: () => NOW }, { id, role }, target, body) };
}

describe("permission matrix for user actions", () => {
  const bodies = [
    { action: "grant_feature", feature: "cover_letter" },
    { action: "block_feature", feature: "tailoring" },
    { action: "grant_pass_days", days: 7 },
    { action: "suspend", reason: "abuse" },
    { action: "add_note", body: "hello" },
  ];
  for (const body of bodies) {
    it(`support cannot ${body.action} and nothing is written`, async () => {
      const { state, run } = setup();
      const result = await run("support", SUPPORT, USER, body);
      assert.equal(result.ok, false);
      assert.equal(!result.ok && result.status, 403);
      assert.equal(state.audit.length, 0);
      assert.equal(state.grants.length + state.notes.length + state.suspended.size, 0);
    });
    it(`admin and founder can ${body.action} and it is audited`, async () => {
      for (const [role, id] of [["admin", ADMIN], ["founder", FOUNDER]] as const) {
        const { state, run } = setup();
        const result = await run(role, id, USER, body);
        assert.equal(result.ok, true, `${role}: ${JSON.stringify(result)}`);
        assert.equal(state.audit.length, 1);
        assert.equal(state.audit[0].action, `user.${body.action}`);
        assert.equal(state.audit[0].actorId, id);
        assert.equal(state.audit[0].targetUserId, USER);
      }
    });
  }
});

describe("grants", () => {
  it("complimentary Pass days become a premium plan grant that ends after the days, never a payment", async () => {
    const { state, run } = setup();
    await run("admin", ADMIN, USER, { action: "grant_pass_days", days: 30, reason: "support goodwill" });
    assert.equal(state.grants.length, 1);
    const grant = state.grants[0];
    assert.deepEqual([grant.kind, grant.scopeType, grant.scopeKey], ["allow", "plan", "premium"]);
    assert.equal(grant.expiresAt?.toISOString(), "2027-01-14T10:00:00.000Z");
  });

  it("feature grant and block store the kind, scope and optional expiry", async () => {
    const { state, run } = setup();
    await run("admin", ADMIN, USER, { action: "grant_feature", feature: "ats_score", expiresInDays: 3 });
    await run("admin", ADMIN, USER, { action: "block_feature", feature: "cover_letter" });
    assert.deepEqual(state.grants.map((g) => [g.kind, g.scopeKey, g.expiresAt?.toISOString() ?? null]), [
      ["allow", "ats_score", "2026-12-18T10:00:00.000Z"],
      ["deny", "cover_letter", null],
    ]);
  });

  it("rejects unknown features, zero or huge days, extra keys and a client-supplied user id", async () => {
    const { state, run } = setup();
    for (const body of [
      { action: "grant_feature", feature: "made_up" },
      { action: "grant_pass_days", days: 0 },
      { action: "grant_pass_days", days: 4000 },
      { action: "grant_pass_days", days: 1.5 },
      { action: "grant_pass_days", days: 5, userId: OTHER },
      { action: "nope" },
      null,
    ]) {
      const result = await run("admin", ADMIN, USER, body);
      assert.equal(!result.ok && result.status, 400, JSON.stringify(body));
    }
    assert.equal(state.audit.length, 0);
  });

  it("revoke only works on a grant that belongs to the user in the URL (IDOR)", async () => {
    const { state, run } = setup();
    await run("admin", ADMIN, OTHER, { action: "grant_feature", feature: "ats_score" });
    const otherGrant = state.grants[0].id;
    const result = await run("admin", ADMIN, USER, { action: "revoke_grant", grantId: otherGrant });
    assert.equal(result.ok, false);
    assert.equal(state.grants[0].revokedAt, null);
    const own = await run("admin", ADMIN, OTHER, { action: "revoke_grant", grantId: otherGrant });
    assert.equal(own.ok, true);
    assert.ok(state.grants[0].revokedAt);
  });

  it("extend adds days from the later of now and the current end, and refuses other users' or open-ended grants", async () => {
    const { state, run } = setup();
    await run("admin", ADMIN, USER, { action: "grant_pass_days", days: 10 });
    const id = state.grants[0].id;
    const extended = await run("admin", ADMIN, USER, { action: "extend_grant", grantId: id, days: 5 });
    assert.equal(extended.ok, true);
    assert.equal(state.grants[0].expiresAt?.toISOString(), "2026-12-30T10:00:00.000Z");
    const wrongUser = await run("admin", ADMIN, OTHER, { action: "extend_grant", grantId: id, days: 5 });
    assert.equal(!wrongUser.ok && wrongUser.status, 404);
    await run("admin", ADMIN, USER, { action: "grant_feature", feature: "ats_score" });
    const open = await run("admin", ADMIN, USER, { action: "extend_grant", grantId: state.grants[1].id, days: 5 });
    assert.equal(!open.ok && open.status, 409);
  });
});

describe("suspension and role protection", () => {
  it("suspend and reactivate change the status and are audited with the reason", async () => {
    const { state, run } = setup();
    await run("admin", ADMIN, USER, { action: "suspend", reason: "chargeback" });
    assert.equal(state.suspended.get(USER), "chargeback");
    assert.equal(state.audit[0].details.reason, "chargeback");
    await run("admin", ADMIN, USER, { action: "reactivate" });
    assert.equal(state.suspended.has(USER), false);
  });

  it("nobody can suspend themselves, and a founder cannot be suspended or blocked", async () => {
    const { state, run } = setup();
    assert.equal((await run("founder", FOUNDER, FOUNDER, { action: "suspend" })).ok, false);
    assert.equal((await run("admin", ADMIN, FOUNDER, { action: "suspend" })).ok, false);
    assert.equal((await run("founder", FOUNDER, FOUNDER, { action: "block_feature", feature: "ats_score" })).ok, false);
    assert.equal(state.suspended.size, 0);
    assert.equal(state.audit.length, 0);
  });

  it("an admin cannot suspend other staff, a founder can suspend an admin", async () => {
    const { state, run } = setup();
    assert.equal((await run("admin", ADMIN, SUPPORT, { action: "suspend" })).ok, false);
    assert.equal((await run("founder", FOUNDER, ADMIN, { action: "suspend" })).ok, true);
    assert.equal(state.suspended.has(ADMIN), true);
  });

  it("an unknown or malformed target is not found and writes nothing", async () => {
    const { state, run } = setup();
    const unknown = await run("admin", ADMIN, "ffffffff-ffff-4fff-8fff-ffffffffffff", { action: "suspend" });
    const bad = await run("admin", ADMIN, "not-a-uuid", { action: "suspend" });
    assert.equal(!unknown.ok && unknown.status, 404);
    assert.equal(!bad.ok && bad.status, 404);
    assert.equal(state.audit.length, 0);
  });
});

describe("notes and audit content", () => {
  it("the note text is stored but never copied to the audit log", async () => {
    const { state, run } = setup();
    await run("admin", ADMIN, USER, { action: "add_note", body: "secret-note-text" });
    assert.equal(state.notes[0].body, "secret-note-text");
    assert.equal(JSON.stringify(state.audit).includes("secret-note-text"), false);
    assert.equal(state.audit[0].details.noteLength, 16);
  });

  it("rejects empty and oversized notes", async () => {
    const { run } = setup();
    assert.equal((await run("admin", ADMIN, USER, { action: "add_note", body: "   " })).ok, false);
    assert.equal((await run("admin", ADMIN, USER, { action: "add_note", body: "x".repeat(2001) })).ok, false);
  });
});

describe("legacy mode (tables not created yet)", () => {
  it("refuses with setup_required and changes nothing when the audit table is missing", async () => {
    const { state, run } = setup();
    state.missing.add("audit");
    const result = await run("admin", ADMIN, USER, { action: "grant_pass_days", days: 5 });
    assert.equal(!result.ok && result.code, "setup_required");
    assert.equal(!result.ok && result.status, 503);
    assert.equal(state.grants.length, 0);
  });

  it("refuses when the grants, status or notes table is missing instead of pretending", async () => {
    for (const [table, body] of [["grants", { action: "grant_feature", feature: "ats_score" }], ["status", { action: "suspend" }], ["notes", { action: "add_note", body: "x" }]] as const) {
      const { state, run } = setup();
      state.missing.add(table);
      const result = await run("admin", ADMIN, USER, body);
      assert.equal(!result.ok && result.code, "setup_required", table);
      assert.ok(state.audit.some((entry) => entry.action.endsWith(".failed")));
    }
  });

  it("a real database failure after the audit entry reports failure and records it", async () => {
    const { state, run } = setup();
    state.failAction = true;
    const result = await run("admin", ADMIN, USER, { action: "grant_feature", feature: "ats_score" });
    assert.equal(!result.ok && result.status, 500);
    assert.equal(state.audit.at(-1)?.action, "user.grant_feature.failed");
  });
});
