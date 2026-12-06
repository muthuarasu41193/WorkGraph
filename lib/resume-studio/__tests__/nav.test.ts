import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { SHELL_DESTINATIONS, shellActive, shellTitle } from "../../shell-nav.ts";

describe("documents navigation", () => {
  it("titles the documents pages", () => {
    assert.equal(shellTitle("/documents"), "Documents");
    assert.equal(shellTitle("/documents/resume/abc"), "Documents");
  });

  it("marks Documents active on the list and on an editor page", () => {
    assert.equal(shellActive("/documents", "/documents"), true);
    assert.equal(shellActive("/documents/resume/abc", "/documents"), true);
    assert.equal(shellActive("/jobs", "/documents"), false);
  });

  it("lists Documents in the sidebar without taking a mobile tab", () => {
    const entry = SHELL_DESTINATIONS.find((dest) => dest.href === "/documents");
    assert.ok(entry);
    assert.equal(entry.tab, false);
    assert.ok(SHELL_DESTINATIONS.filter((dest) => dest.tab).length <= 5);
  });
});
