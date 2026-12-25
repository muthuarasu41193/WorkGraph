/** The app keeps reviewers' account ids on the server. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { mapVaultReviewRow } from "../../vault.ts";
import { ownReviewIds } from "../own-reviews.ts";

const server = readFileSync(new URL("../../vault-server.ts", import.meta.url), "utf8").replace(/\r\n/g, "\n");

function reader(result: { data: unknown; error: unknown }) {
  const filters: [string, string][] = [];
  const query = {
    eq(column: string, value: string) {
      filters.push([column, value]);
      return query;
    },
    then: (resolve: (value: typeof result) => unknown) => resolve(result),
  };
  return { db: { from: () => ({ select: () => query }) } as never, filters };
}

describe("reviewer account id", () => {
  it("is not part of a review sent to the page or the API", () => {
    const review = mapVaultReviewRow({ id: "r", experience_id: "e", user_id: "u", rating: 5 }, { isOwn: true });
    assert.ok(!("user_id" in review));
    assert.ok(!("purchase_id" in review));
    assert.equal(review.is_own, true);
  });

  it("is never asked for, or filtered on, with the viewer's own rights", () => {
    assert.doesNotMatch(server, /\.select\("[^"]*\buser_id\b[^"]*(rating|hidden_at)/);
    const viewerQueries = server.match(/await supabase\s*\.from\("vault_reviews"\)[^;]*;/g) ?? [];
    assert.ok(viewerQueries.length >= 5);
    assert.doesNotMatch(server.match(/const REVIEW_SELECT = "[^"]*"/)![0], /user_id|purchase_id/);
    for (const query of viewerQueries) assert.doesNotMatch(query, /\.eq\("(user_id|purchase_id)"|\.select\("[^"]*(user_id|purchase_id)/);
  });

  it("tells the viewer which reviews are theirs, asking only about them", async () => {
    const { db, filters } = reader({ data: [{ id: "r1" }], error: null });
    assert.deepEqual(await ownReviewIds(db, "guide", "me"), new Set(["r1"]));
    assert.deepEqual(filters, [["experience_id", "guide"], ["user_id", "me"]]);
  });

  it("claims none for a visitor, or when the lookup fails", async () => {
    const visitor = reader({ data: [{ id: "r1" }], error: null });
    assert.equal((await ownReviewIds(visitor.db, "guide", null)).size, 0);
    assert.deepEqual(visitor.filters, []);
    const failed = reader({ data: null, error: { message: "permission denied" } });
    assert.equal((await ownReviewIds(failed.db, "guide", "me")).size, 0);
  });
});
