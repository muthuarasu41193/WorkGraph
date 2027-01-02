import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { SHELL_DESTINATIONS, shellActive, shellDestinations, shellInitials } from "../shell-nav";

const primary = SHELL_DESTINATIONS.filter((dest) => dest.group === "primary");
const activeAt = (pathname: string, search = "") =>
  primary.filter((dest) => shellActive(pathname, dest.href, search)).map((dest) => dest.label);

describe("sidebar", () => {
  it("keeps the vault's sections out of the sidebar, listed for search only", () => {
    const vault = (questions: boolean, prep: boolean) =>
      shellDestinations(questions, prep).filter((dest) => dest.group === "vault").map((dest) => dest.label);
    assert.deepEqual(vault(false, false), ["My contributions"]);
    assert.deepEqual(vault(true, true), ["My preparation", "My contributions"]);
    for (const path of ["/preparation", "/dashboard"]) {
      assert.deepEqual(activeAt(`/interview-vault${path}`), ["Interview vault"]);
    }
  });

  it("lists Interview questions in the sidebar once there are questions", () => {
    const labels = shellDestinations(true).filter((dest) => dest.group === "primary").map((dest) => dest.label);
    assert.deepEqual(labels.slice(0, 3), ["Dashboard", "Interview vault", "Interview questions"]);
    for (const path of ["/questions", "/questions/abc", "/questions/for-job"]) {
      assert.deepEqual(activeAt(`/interview-vault${path}`), ["Interview questions"]);
    }
  });

  it("puts the Interview Vault first after the dashboard", () => {
    assert.deepEqual(
      shellDestinations(false).filter((dest) => dest.group === "primary").map((dest) => dest.label),
      ["Dashboard", "Interview vault", "Find jobs", "Tracker", "Resume check", "Notes & to-dos", "Cover Letter Builder"],
    );
  });

  it("keeps the other pages in the account menu", () => {
    const account = SHELL_DESTINATIONS.filter((dest) => dest.group === "account").map((dest) => dest.label);
    assert.deepEqual(account, [
      "Plan and billing", "Interview prep", "Dismissed jobs", "Profile", "Settings",
    ]);
  });

  it("highlights exactly one item per page", () => {
    assert.deepEqual(activeAt("/home"), ["Dashboard"]);
    assert.deepEqual(activeAt("/profile"), ["Dashboard"]);
    assert.deepEqual(activeAt("/profile", "view=cover-letters"), ["Cover Letter Builder"]);
    assert.deepEqual(activeAt("/jobs/42"), ["Find jobs"]);
    assert.deepEqual(activeAt("/interview-vault/abc"), ["Interview vault"]);
    assert.deepEqual(activeAt("/interview-vault/dashboard"), ["Interview vault"]);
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
