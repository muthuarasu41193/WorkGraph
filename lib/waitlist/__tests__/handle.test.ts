/** The waitlist and contact routes: nothing reports success unless the database kept it. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Rpc, RpcResult } from "../../questions/contribute-store.ts";
import { handleContact, handleWaitlist } from "../handle.ts";

function post(body: unknown, origin = "http://localhost") {
  return new Request("http://localhost/api", {
    method: "POST",
    headers: { "Content-Type": "application/json", host: "localhost", origin },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function fakeRpc(result: RpcResult = { status: "ok" }) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const rpc: Rpc = async (fn, args) => {
    calls.push({ fn, args });
    return result;
  };
  return { rpc, calls };
}

const allow = () => ({ allowed: true, retryAfterSec: 0 });
const message = { name: "Asha", email: "Asha@Example.test ", subject: "general", message: "I have a question." };

describe("waitlist route", () => {
  it("saves a valid address, trimmed and lower-cased", async () => {
    const { rpc, calls } = fakeRpc();
    const response = await handleWaitlist(post({ email: "  New@Example.test " }), { rpc, rateLimit: allow });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true });
    assert.equal(calls[0].fn, "join_waitlist");
    assert.equal(calls[0].args.p_email, "new@example.test");
    assert.equal(calls[0].args.p_source, "waitlist");
  });

  it("rejects bad input without touching the database", async () => {
    for (const body of [{}, { email: "not-an-email" }, { email: `${"a".repeat(250)}@x.test` }, "{oops"]) {
      const { rpc, calls } = fakeRpc();
      const response = await handleWaitlist(post(body), { rpc, rateLimit: allow });
      assert.equal(response.status, 400);
      assert.equal(calls.length, 0);
    }
  });

  it("refuses another origin and a fast repeat", async () => {
    const { rpc, calls } = fakeRpc();
    const other = await handleWaitlist(post({ email: "a@x.test" }, "http://evil.test"), { rpc, rateLimit: allow });
    assert.equal(other.status, 403);
    const fast = await handleWaitlist(post({ email: "a@x.test" }), {
      rpc,
      rateLimit: () => ({ allowed: false, retryAfterSec: 60 }),
    });
    assert.equal(fast.status, 429);
    assert.equal(calls.length, 0);
  });

  it("stores nothing for a filled honeypot", async () => {
    const { rpc, calls } = fakeRpc();
    const response = await handleWaitlist(post({ email: "a@x.test", website: "x" }), { rpc, rateLimit: allow });
    assert.equal(response.status, 200);
    assert.equal(calls.length, 0);
  });

  it("never reports success when storage fails", async () => {
    for (const [status, code] of [["missing", 503], ["error", 500], ["full", 429]] as const) {
      const response = await handleWaitlist(post({ email: "a@x.test" }), {
        rpc: fakeRpc({ status }).rpc,
        rateLimit: allow,
      });
      assert.equal(response.status, code);
      const body = await response.json();
      assert.equal(body.ok, false);
      assert.match(body.error, /hello@getworkgraph\.com/);
    }
    const thrown = await handleWaitlist(post({ email: "a@x.test" }), {
      rpc: async () => {
        throw new Error("network");
      },
      rateLimit: allow,
    });
    assert.equal(thrown.status, 500);
  });
});

describe("contact route", () => {
  it("saves the message and passes the waitlist choice", async () => {
    const { rpc, calls } = fakeRpc();
    const response = await handleContact(post({ ...message, joinWaitlist: true }), { rpc, rateLimit: allow });
    assert.equal(response.status, 200);
    assert.equal(calls[0].fn, "save_contact_message");
    assert.equal(calls[0].args.p_email, "asha@example.test");
    assert.equal(calls[0].args.p_join, true);
  });

  it("rejects bad input", async () => {
    for (const change of [{ name: "" }, { email: "x" }, { subject: "nope" }, { message: "short" }, { message: "a".repeat(4001) }]) {
      const { rpc, calls } = fakeRpc();
      const response = await handleContact(post({ ...message, ...change }), { rpc, rateLimit: allow });
      assert.equal(response.status, 400);
      assert.equal(calls.length, 0);
    }
  });

  it("says so when the message was not saved", async () => {
    const response = await handleContact(post(message), { rpc: fakeRpc({ status: "missing" }).rpc, rateLimit: allow });
    assert.equal(response.status, 503);
    assert.equal((await response.json()).ok, false);
  });
});
