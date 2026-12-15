import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { isMissingRelationError } from "../missing-relation.ts";

describe("isMissingRelationError", () => {
  it("recognises the Postgres and PostgREST codes for a missing table or function", () => {
    for (const code of ["42P01", "42883", "PGRST205", "PGRST202"]) {
      assert.equal(isMissingRelationError({ code }), true, code);
    }
  });

  it("does not treat other database failures as a missing table", () => {
    for (const code of ["42501", "57014", "08006", "PGRST301", "23505"]) {
      assert.equal(isMissingRelationError({ code }), false, code);
    }
  });

  it("returns false for null, undefined and values without a code", () => {
    assert.equal(isMissingRelationError(null), false);
    assert.equal(isMissingRelationError(undefined), false);
    assert.equal(isMissingRelationError({ message: "boom" }), false);
    assert.equal(isMissingRelationError("42P01"), false);
  });
});
