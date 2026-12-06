import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatJobFreshness } from "../job-freshness";
import { PROFILE_MATCH_MIN_PERCENT, scoreJobCard, titleFamilyOf, titleFamilyTerms } from "../job-match";

const NOW = Date.parse("2026-10-23T12:00:00.000Z");

/** Representative recruiting profile. The owner's production profile is not available in this environment. */
const RECRUITER = {
  skills: [
    "Technical recruiting",
    "Talent acquisition",
    "Sourcing",
    "Boolean search",
    "Applicant tracking systems",
    "Stakeholder management",
    "Interviewing",
    "Offer negotiation",
    "LinkedIn Recruiter",
  ],
  headline: "Technical Recruiter",
  summary:
    "Recruiting for engineering and product teams. Full-cycle talent acquisition, stakeholder management, and offer negotiation.",
};

function daysAgo(days: number): string {
  return new Date(NOW - days * 86_400_000).toISOString();
}

describe("scoreJobCard reweight", () => {
  it("scores Chief Engineer below 40% for a recruiting skill set", () => {
    const scored = scoreJobCard(
      {
        title: "Chief Engineer",
        description:
          "Lead the engineering organization. 15+ years building distributed systems, hiring engineers, and setting technical direction.",
        postedAtIso: daysAgo(10),
      },
      RECRUITER,
      NOW,
    );
    assert.ok(scored.matchPercent < PROFILE_MATCH_MIN_PERCENT);
    assert.equal(scored.matchedSkills.length, 0);
    assert.equal(scored.subScores.skillOverlap, 0);
    assert.ok(scored.subScores.seniority < scored.subScores.skillOverlap + 8);
  });

  it("ranks skill overlap and title family above seniority", () => {
    const chief = scoreJobCard(
      {
        title: "Chief Engineer",
        description: "Own architecture and mentor senior staff engineers.",
        postedAtIso: daysAgo(2),
      },
      RECRUITER,
      NOW,
    );
    const recruiter = scoreJobCard(
      {
        title: "Senior Technical Recruiter",
        description:
          "Full-cycle technical recruiting, sourcing, boolean search, and offer negotiation in our applicant tracking system.",
        postedAtIso: daysAgo(2),
      },
      RECRUITER,
      NOW,
    );
    assert.ok(recruiter.matchPercent >= PROFILE_MATCH_MIN_PERCENT);
    assert.ok(recruiter.matchPercent > chief.matchPercent);
    assert.ok(recruiter.subScores.skillOverlap > recruiter.subScores.seniority);
    assert.ok(recruiter.subScores.titleFamily > recruiter.subScores.seniority);
    assert.ok(recruiter.score > chief.score);
  });

  it("ranks a job older than 30 days below the same role posted recently", () => {
    const fresh = scoreJobCard(
      {
        title: "Technical Recruiter",
        description: "Technical recruiting and sourcing for product teams.",
        postedAtIso: daysAgo(1),
      },
      RECRUITER,
      NOW,
    );
    const stale = scoreJobCard(
      {
        title: "Technical Recruiter",
        description: "Technical recruiting and sourcing for product teams.",
        postedAtIso: daysAgo(139),
      },
      RECRUITER,
      NOW,
    );
    assert.ok(fresh.score > stale.score);
    assert.ok(stale.matchPercent <= fresh.matchPercent);
    assert.equal(formatJobFreshness(daysAgo(139), NOW), "Posted 139 days ago, may no longer be open");
  });
});

describe("non-technical title families and aliases", () => {
  it("names a family for non-engineering titles", () => {
    for (const [title, family] of [
      ["Senior Accountant", "finance"],
      ["FP&A Manager", "finance"],
      ["Customer Support Specialist", "customer"],
      ["Supply Chain Planner", "operations"],
      ["Registered Nurse", "healthcare"],
      ["High School Teacher", "education"],
      ["Corporate Counsel", "legal"],
      ["Business Development Manager", "sales"],
      ["HR Business Partner", "people"],
      ["UX Researcher", "design"],
    ]) {
      assert.equal(titleFamilyOf(title), family, title);
    }
  });

  it("keeps existing families on titles that also name a new one", () => {
    assert.equal(titleFamilyOf("Finance Systems Engineer"), "engineering");
    assert.equal(titleFamilyOf("People Operations Partner"), "people");
  });

  it("exposes a family's terms and nothing for an unknown family", () => {
    assert.ok(titleFamilyTerms("finance").includes("accountant"));
    assert.deepEqual(titleFamilyTerms("nope"), []);
  });

  it("matches non-technical aliases", () => {
    const scored = scoreJobCard(
      { title: "Senior Accountant", description: "Bookkeeping and month-end close.", postedAtIso: daysAgo(2) },
      { skills: ["Accounting"], headline: "Finance Manager" },
      NOW,
    );
    assert.deepEqual(scored.matchedSkills, ["Accounting"]);
    assert.equal(scored.subScores.titleFamily, 22);
  });
});

describe("aliases do not double count", () => {
  it("counts one word in a posting for one of two sibling skills", () => {
    const scored = scoreJobCard(
      { title: "People Operations Partner", description: "Not a recruiting role.", postedAtIso: daysAgo(2) },
      RECRUITER,
      NOW,
    );
    assert.deepEqual(scored.matchedSkills, []);
  });
});
