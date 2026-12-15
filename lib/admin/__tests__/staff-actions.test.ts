import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { handleStaffAction } from "../staff-actions.ts";
import { fakeStore, freshState } from "./helpers/fake-store.ts";

const FOUNDER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const FOUNDER2 = "a2a2a2a2-a2a2-4a2a-8a2a-a2a2a2a2a2a2";
const ADMIN = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const SUPPORT = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const USER = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

function setup() {
  const state = freshState();
  for (const id of [FOUNDER, FOUNDER2, ADMIN, SUPPORT, USER]) state.users.add(id);
  state.roles.set(FOUNDER, "founder").set(FOUNDER2, "founder").set(ADMIN, "admin").set(SUPPORT, "support");
  state.emails.set("person@example.test", USER);
  const store = fakeStore(state);
  return { state, run: (role: "founder" | "admin" | "support", id: string, body: unknown) => handleStaffAction({ store }, { id, role }, body) };
}

describe("staff management", () => {
  it("only the founder can manage staff", async () => {
    for (const [role, id] of [["admin", ADMIN], ["support", SUPPORT]] as const) {
      const { state, run } = setup();
      const result = await run(role, id, { action: "add", identifier: USER, role: "admin" });
      assert.equal(!result.ok && result.status, 403);
      assert.equal(state.roles.has(USER), false);
      assert.equal(state.audit.length, 0);
    }
  });

  it("the founder adds by email or id, changes a role and removes, each audited", async () => {
    const { state, run } = setup();
    assert.equal((await run("founder", FOUNDER, { action: "add", identifier: "Person@Example.test", role: "support" })).ok, true);
    assert.equal(state.roles.get(USER), "support");
    assert.equal((await run("founder", FOUNDER, { action: "set_role", userId: USER, role: "admin" })).ok, true);
    assert.equal(state.roles.get(USER), "admin");
    assert.equal((await run("founder", FOUNDER, { action: "remove", userId: USER })).ok, true);
    assert.equal(state.roles.has(USER), false);
    assert.deepEqual(state.audit.map((a) => a.action), ["staff.add", "staff.set_role", "staff.remove"]);
  });

  it("nobody can promote or remove themselves", async () => {
    const { state, run } = setup();
    assert.equal((await run("founder", FOUNDER, { action: "set_role", userId: FOUNDER, role: "admin" })).ok, false);
    assert.equal((await run("founder", FOUNDER, { action: "remove", userId: FOUNDER })).ok, false);
    assert.equal(state.roles.get(FOUNDER), "founder");
  });

  it("a founder role cannot be changed or removed from the panel, even by another founder", async () => {
    const { state, run } = setup();
    assert.equal((await run("founder", FOUNDER, { action: "remove", userId: FOUNDER2 })).ok, false);
    assert.equal((await run("founder", FOUNDER, { action: "set_role", userId: FOUNDER2, role: "support" })).ok, false);
    assert.equal(state.roles.get(FOUNDER2), "founder");
  });

  it("the founder role cannot be granted from the panel", async () => {
    const { run } = setup();
    assert.equal((await run("founder", FOUNDER, { action: "add", identifier: USER, role: "founder" })).ok, false);
  });

  it("refuses an unknown user, an existing staff member on add, and a non-staff target on remove", async () => {
    const { run } = setup();
    assert.equal((await run("founder", FOUNDER, { action: "add", identifier: "nobody@example.test", role: "admin" })).ok, false);
    assert.equal((await run("founder", FOUNDER, { action: "add", identifier: ADMIN, role: "support" })).ok, false);
    assert.equal((await run("founder", FOUNDER, { action: "remove", userId: USER })).ok, false);
  });

  it("refuses with setup_required when the roles or audit tables are missing", async () => {
    for (const table of ["roles", "audit"] as const) {
      const { state, run } = setup();
      state.missing.add(table);
      const result = await run("founder", FOUNDER, { action: "add", identifier: USER, role: "admin" });
      assert.equal(!result.ok && result.code, "setup_required", table);
      assert.equal(state.roles.has(USER), false);
    }
  });
});
