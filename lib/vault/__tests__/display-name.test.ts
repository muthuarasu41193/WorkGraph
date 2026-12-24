import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { cleanDisplayName, displayNameProblem } from "../display-name";
import { ALLOWED_NAMES, REFUSED_NAMES } from "./display-name-cases";

describe("seller display name", () => {
  it("refuses contact details, links and hidden or look-alike characters", () => {
    for (const name of REFUSED_NAMES) assert.ok(displayNameProblem(name), JSON.stringify(name));
  });

  it("allows ordinary names and initials", () => {
    for (const name of ALLOWED_NAMES) assert.equal(displayNameProblem(name), null, name);
  });

  it("refuses Latin mixed with look-alike letters and stacked marks", () => {
    assert.ok(displayNameProblem("Rаvi")); // Cyrillic а
    assert.ok(displayNameProblem("Rav\u0301\u0301\u0301\u0301i"));
  });

  it("tidies spacing and width before saving", () => {
    assert.equal(cleanDisplayName("  Ravi \u00a0  Ｋumar "), "Ravi Kumar");
  });
});
