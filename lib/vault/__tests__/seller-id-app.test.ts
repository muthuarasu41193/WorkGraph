/** The app keeps a seller's account id on the server. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { sellerIdFor, VAULT_LIST_SELECT } from "../../vault.ts";
import { attachGuideBodies, VAULT_ROW_SELECT } from "../guide-body.ts";

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const server = source("../../vault-server.ts");

describe("seller account id", () => {
  it("is not asked for with the viewer's own rights", () => {
    for (const select of [VAULT_ROW_SELECT, VAULT_LIST_SELECT]) {
      assert.ok(!select.split(",").includes("seller_id"), select);
    }
    assert.doesNotMatch(server, /\.select\("seller_id/);
    assert.doesNotMatch(source("../../prep-pack/server.ts"), /seller_id/);
  });

  it("is added by the server to rows the viewer could already see", async () => {
    let asked = "";
    const db = {
      from: () => ({
        select: (columns: string) => {
          asked = columns;
          return { in: async () => ({ data: [{ id: "a", seller_id: "s" }], error: null }) };
        },
      }),
    };
    const rows = await attachGuideBodies(db as never, [{ id: "a" }]);
    assert.ok(asked.split(",").includes("seller_id"));
    assert.equal(rows[0].seller_id, "s");
  });

  it("is sent to the seller themselves and to nobody else", () => {
    assert.equal(sellerIdFor("s", "s"), "s");
    assert.equal(sellerIdFor("other", "s"), "");
    assert.equal(sellerIdFor(null, "s"), "");
    assert.equal(sellerIdFor(undefined, ""), "");
  });

  it("is left out of the public list and the public guide", () => {
    assert.match(server, /seller_id: sellerIdFor\(user\?\.id, item\.seller_id\)/);
    assert.match(server, /seller_id: sellerIdFor\(user\?\.id, experience\.seller_id\)/);
  });

  it("is filtered on only with the server's rights", () => {
    // One per seller-only read: public seller page, publish, draft, dashboard.
    const filters = [...server.matchAll(/\.eq\("seller_id"/g)].length;
    assert.equal(filters, 3);
    // The list filters on it too, and is only handed the server's reader when asked for one seller.
    assert.equal([...source("../browse.ts").matchAll(/\.eq\("seller_id"/g)].length, 1);
    assert.match(server, /queryGuidePage\(sellerId \? sellerReader\(supabase\) : supabase/);
    assert.equal([...server.matchAll(/sellerReader\(supabase\)/g)].length, 3);
  });

  it("is never read back when a seller saves links", () => {
    const store = source("../resources-store.ts");
    assert.doesNotMatch(store, /\.upsert\(/);
    assert.match(store, /createSupabaseAdminClient\(\) \?\? supabase/);
  });
});
