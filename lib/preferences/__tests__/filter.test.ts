import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { JobRow } from "../../job-dashboard";
import { jobMatchesPreferences, locationTerms } from "../filter";
import { hasActivePreferences, toStoredPreferences, type StoredPreferences } from "../normalize";

function row(partial: Partial<JobRow>): JobRow {
  return {
    id: 1,
    external_id: "x",
    title: "Technical Recruiter",
    company: "Acme",
    location: "Pune, India",
    description: "",
    apply_url: "",
    posted_at: null,
    source: "greenhouse",
    kind: null,
    classification: null,
    is_community: false,
    ...partial,
  };
}

function check(prefs: StoredPreferences, keep: Partial<JobRow>, drop: Partial<JobRow>): void {
  assert.equal(jobMatchesPreferences(row(keep), prefs), true, `keep ${JSON.stringify(keep)}`);
  assert.equal(jobMatchesPreferences(row(drop), prefs), false, `drop ${JSON.stringify(drop)}`);
}

describe("jobMatchesPreferences", () => {
  it("matches a target role by all its words or by title family", () => {
    check({ targetRoles: ["Product Manager"] }, { title: "Senior Product Manager, Growth" }, { title: "Staff Software Engineer" });
    check({ targetRoles: ["Finance Manager"] }, { title: "Senior Accountant" }, { title: "Registered Nurse" });
  });

  it("matches a preferred location and lets remote through", () => {
    check({ preferredLocations: ["Pune"] }, { location: "Pune, India" }, { location: "Austin, TX" });
    assert.equal(jobMatchesPreferences(row({ location: "Remote" }), { preferredLocations: ["Pune"] }), true);
    assert.equal(
      jobMatchesPreferences(row({ location: "Remote" }), { preferredLocations: ["Pune"], locationMode: "onsite" }),
      false,
    );
  });

  it("treats Bangalore and Bengaluru as one place", () => {
    assert.equal(jobMatchesPreferences(row({ location: "Bengaluru, India" }), { preferredLocations: ["Bangalore"] }), true);
  });

  it("reads India as its cities and not as Indiana", () => {
    check({ preferredLocations: ["India"] }, { location: "Bengaluru" }, { location: "Indianapolis, Indiana" });
    assert.ok(locationTerms("India").includes("hyderabad"));
  });

  it("filters by work mode", () => {
    check({ locationMode: "remote" }, { location: "Remote - India" }, { location: "Pune" });
    check({ locationMode: "remote" }, { location: "Anywhere", source: "remoteok" }, { location: "Pune (Hybrid)" });
    check({ locationMode: "hybrid" }, { location: "Hybrid - Pune" }, { location: "Remote" });
    check({ locationMode: "onsite" }, { location: "Pune" }, { location: "Location TBD" });
  });

  it("keeps an unstated job type only when full-time is wanted", () => {
    check({ jobTypes: ["Contract"] }, { title: "Recruiter (Contract)" }, { title: "Recruiter" });
    check({ jobTypes: ["Full-time"] }, { title: "Recruiter" }, { title: "Recruiting Intern" });
  });

  it("does not read internal as intern", () => {
    assert.equal(jobMatchesPreferences(row({ title: "Internal Auditor" }), { jobTypes: ["Internship"] }), false);
    assert.equal(jobMatchesPreferences(row({ title: "Internal Auditor" }), { jobTypes: ["Full-time"] }), true);
  });

  it("drops titles clearly outside the experience level", () => {
    check({ experienceLevel: "Entry (0-2yr)" }, { title: "Recruiter" }, { title: "Senior Recruiter" });
    check({ experienceLevel: "Mid (2-5yr)" }, { title: "Senior Recruiter" }, { title: "Director of Talent" });
    check({ experienceLevel: "Senior (5-8yr)" }, { title: "Lead Recruiter" }, { title: "Junior Recruiter" });
    check({ experienceLevel: "Lead (8-12yr)" }, { title: "Director of Talent" }, { title: "Recruiting Intern" });
    check({ experienceLevel: "Executive (12yr+)" }, { title: "Vice President, Talent" }, { title: "Senior Recruiter" });
  });

  it("keeps unstated pay and other currencies, drops stated pay below the minimum", () => {
    const prefs: StoredPreferences = { salaryMin: 2000, currency: "INR" };
    assert.equal(jobMatchesPreferences(row({ description: "Great team." }), prefs), true);
    assert.equal(jobMatchesPreferences(row({ description: "Salary $90,000 per year." }), prefs), true);
    assert.equal(jobMatchesPreferences(row({ description: "CTC 12 LPA." }), prefs), false);
    assert.equal(jobMatchesPreferences(row({ description: "CTC 30 LPA." }), prefs), true);
  });

  it("never drops a job whose pay is monthly, weekly or daily", () => {
    const prefs: StoredPreferences = { salaryMin: 60, currency: "USD" };
    for (const description of [
      "Salary: $8,000 - $10,000 per month",
      "Pay $2,000 a week",
      "$300/day",
      "Monthly stipend $5,000",
    ]) {
      assert.equal(jobMatchesPreferences(row({ description }), prefs), true, description);
    }
  });

  it("applies no pay filter without a currency", () => {
    assert.equal(jobMatchesPreferences(row({ description: "CTC 12 LPA." }), { salaryMin: 2000 }), true);
  });

  it("requires every set preference", () => {
    assert.equal(
      jobMatchesPreferences(row({ location: "Pune" }), { targetRoles: ["Product Manager"], preferredLocations: ["Pune"] }),
      false,
    );
  });
});

describe("toStoredPreferences", () => {
  it("never stores resume fields or visa filters", () => {
    assert.deepEqual(
      toStoredPreferences({
        targetRoles: ["Recruiter"],
        headline: "x",
        summary: "y",
        skills: ["z"],
        visaSponsorshipOnly: true,
        easyApplyOnly: true,
        salaryMax: 5,
      }),
      { targetRoles: ["Recruiter"] },
    );
  });

  it("drops empty lists and 'any'", () => {
    assert.deepEqual(toStoredPreferences({ targetRoles: [], locationMode: "any", experienceLevel: "any" }), {});
  });

  it("is active only when something would filter", () => {
    assert.equal(hasActivePreferences(null), false);
    assert.equal(hasActivePreferences({}), false);
    assert.equal(hasActivePreferences({ currency: "INR", salaryPeriod: "year" }), false);
    assert.equal(hasActivePreferences({ salaryMin: 100 }), false);
    assert.equal(hasActivePreferences({ salaryMin: 100, currency: "INR" }), true);
    assert.equal(hasActivePreferences({ targetRoles: ["Recruiter"] }), true);
  });
});
