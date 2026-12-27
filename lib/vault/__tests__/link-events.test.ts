import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { PRODUCT_EVENT_NAMES } from "../../metrics/events";
import { handleVaultLink } from "../link-events";

const USER = "11111111-1111-4111-8111-111111111111";

const post = (body: unknown, origin = "https://getworkgraph.com") =>
  new Request("https://getworkgraph.com/api/vault/events", {
    method: "POST",
    headers: { "Content-Type": "application/json", origin, host: "getworkgraph.com" },
    body: JSON.stringify(body),
  });

describe("followed suggestion events", () => {
  it("records the link's kind only, for a signed-in person on this site", async () => {
    const seen: unknown[] = [];
    const deps = {
      getUser: async () => ({ id: USER }),
      track: async (...args: unknown[]) => {
        seen.push(args);
        return { ok: true as const };
      },
    };
    assert.equal((await handleVaultLink(post({ link: "job" }), deps)).status, 204);
    assert.deepEqual(seen, [["vault_link_clicked", USER, { link: "job" }]]);
    assert.equal((await handleVaultLink(post({ link: "job", note: "me@x.com" }), deps)).status, 400);
    assert.equal((await handleVaultLink(post({ link: "job" }, "https://evil.example"), deps)).status, 403);
    assert.equal((await handleVaultLink(post({ link: "job" }), { ...deps, getUser: async () => null })).status, 401);
    assert.equal(seen.length, 1);
  });
});

describe("vault product events SQL", () => {
  const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");

  it("allows every event the app records, in the migration and the run-now file", () => {
    const migration = read("supabase/migrations/20270103120000_vault_product_events.sql");
    assert.equal(read("supabase/vault-events-run-now.sql"), migration);
    for (const name of PRODUCT_EVENT_NAMES) assert.match(migration, new RegExp(`'${name}'`));
  });
});
