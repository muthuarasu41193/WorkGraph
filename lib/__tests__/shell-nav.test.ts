import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { SHELL_DESTINATIONS, shellActive, shellInitials } from "../shell-nav";

const primary = SHELL_DESTINATIONS.filter((dest) => dest.group === "primary");
const activeAt = (pathname: string, search = "") =>
  primary.filter((dest) => shellActive(pathname, dest.href, search)).map((dest) => dest.label);

describe("sidebar", () => {
  it("lists the six items of the approved design, in order", () => {
    assert.deepEqual(
      primary.map((dest) => dest.label),
      ["Dashboard", "Find jobs", "Interview vault", "Resume Builder", "Cover Letter Builder", "My contributions"],
    );
  });

  it("keeps the other pages in the account menu", () => {
    const account = SHELL_DESTINATIONS.filter((dest) => dest.group === "account").map((dest) => dest.label);
    assert.deepEqual(account, [
      "Tracker", "Interview prep", "Insights", "Alerts", "WorkGraph Direct", "Resume Intelligence", "Hidden jobs discovery",
      "Job news", "Dismissed jobs", "Prep notes", "Profile", "Settings",
    ]);
  });

  it("highlights exactly one item per page", () => {
    assert.deepEqual(activeAt("/home"), ["Dashboard"]);
    assert.deepEqual(activeAt("/profile"), ["Dashboard"]);
    assert.deepEqual(activeAt("/profile", "view=cover-letters"), ["Cover Letter Builder"]);
    assert.deepEqual(activeAt("/jobs/42"), ["Find jobs"]);
    assert.deepEqual(activeAt("/interview-vault/abc"), ["Interview vault"]);
    assert.deepEqual(activeAt("/interview-vault/dashboard"), ["My contributions"]);
    assert.deepEqual(activeAt("/documents/resume/abc"), ["Resume Builder"]);
    assert.deepEqual(activeAt("/profile", "view=settings"), []);
  });

  it("leaves room for a More button in the phone tab bar", () => {
    assert.equal(SHELL_DESTINATIONS.filter((dest) => dest.tab).length, 4);
  });
});

describe("avatar initials", () => {
  it("uses the first two names", () => {
    assert.equal(shellInitials("Muthu Arasu", "x@y.com"), "MA");
  });

  it("falls back to the email, then to the product", () => {
    assert.equal(shellInitials("  ", "dana@example.com"), "D");
    assert.equal(shellInitials(null, null), "WG");
  });
});
