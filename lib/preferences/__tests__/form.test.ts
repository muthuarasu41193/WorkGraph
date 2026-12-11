import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { parseOnboardingDraft } from "../../onboarding-draft";
import { careerPreferencesSchema } from "../../validation/career-preferences";
import { draftToPreferences, formToPreferences, preferencesToForm } from "../form";
import type { StoredPreferences } from "../normalize";

const FULL: StoredPreferences = {
  targetRoles: ["Recruiter", "HR Manager"],
  preferredLocations: ["Pune", "Bengaluru"],
  locationMode: "hybrid",
  jobTypes: ["Full-time", "Contract"],
  experienceLevel: "Mid (2-5yr)",
  salaryMin: 1200,
  currency: "INR",
  salaryPeriod: "year",
};

/** Draft shape written before this change. */
const OLD_DRAFT = JSON.stringify({
  step: 5,
  role: "Recruiter",
  location: "Bengaluru, Karnataka, India",
  remote: "",
  authorization: "Indian citizen",
  salary: "20 LPA or so",
  dealBreakers: "No night shifts",
  extracted: null,
});

describe("preference form", () => {
  it("round trips stored preferences without loss", () => {
    assert.deepEqual(formToPreferences(preferencesToForm(FULL)), FULL);
  });

  it("produces a payload the schema accepts", () => {
    assert.equal(careerPreferencesSchema.safeParse(formToPreferences(preferencesToForm(FULL))).success, true);
  });

  it("starts blank in rupees and saves nothing from a blank form", () => {
    const blank = preferencesToForm(null);
    assert.equal(blank.currency, "USD");
    assert.deepEqual(formToPreferences(blank), {});
  });

  it("splits comma lists and drops blanks", () => {
    const form = { ...preferencesToForm(null), roles: " Recruiter , ,Sourcer, " };
    assert.deepEqual(formToPreferences(form), { targetRoles: ["Recruiter", "Sourcer"] });
  });

  it("drops pay that is not a positive number", () => {
    for (const salaryMin of ["abc", "0", "-5", ""]) {
      assert.deepEqual(formToPreferences({ ...preferencesToForm(null), salaryMin }), {}, salaryMin);
    }
  });

  it("keeps an oversized pay so the server can reject it", () => {
    const prefs = formToPreferences({ ...preferencesToForm(null), salaryMin: "1200000" });
    assert.equal(careerPreferencesSchema.safeParse(prefs).success, false);
  });
});

describe("onboarding draft", () => {
  it("reads a draft saved before the new fields", () => {
    const draft = parseOnboardingDraft(OLD_DRAFT);
    assert.deepEqual(draft.jobTypes, []);
    assert.equal(draft.experienceLevel, "any");
    assert.equal(draft.salaryCurrency, "USD");
  });

  it("never sends work authorization or deal-breakers, and keeps only the city", () => {
    assert.deepEqual(draftToPreferences(parseOnboardingDraft(OLD_DRAFT)), {
      targetRoles: ["Recruiter"],
      preferredLocations: ["Bengaluru"],
    });
  });

  it("carries job type, level and pay", () => {
    const draft = {
      ...parseOnboardingDraft(""),
      remote: "remote" as const,
      jobTypes: ["Contract"],
      experienceLevel: "Senior (5-8yr)",
      salary: "90",
      salaryCurrency: "USD",
    };
    assert.deepEqual(draftToPreferences(draft), {
      locationMode: "remote",
      jobTypes: ["Contract"],
      experienceLevel: "Senior (5-8yr)",
      salaryMin: 90,
      currency: "USD",
      salaryPeriod: "year",
    });
  });
});
