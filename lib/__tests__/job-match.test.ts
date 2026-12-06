import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatJobFreshness } from "../job-freshness";
import { PROFILE_MATCH_MIN_PERCENT, scoreJobCard } from "../job-match";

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

describe("scoreJobCard whole-word skill matching", () => {
  const score = (skills: string[], title: string, description: string, headline?: string) =>
    scoreJobCard({ title, description, postedAtIso: daysAgo(2) }, { skills, headline }, NOW);

  it("does not match a skill inside a longer word", () => {
    const cases: [string, string, string][] = [
      ["Rust", "We trust our team to ship.", "trust"],
      ["Excel", "Excellent communication skills required.", "excellent"],
      ["Java", "Build web apps in JavaScript.", "javascript"],
      ["Docker", "Dockerfile maintenance only.", "dockerfile"],
    ];
    for (const [skill, description, word] of cases) {
      const scored = score([skill], "Operations Associate", description);
      assert.deepEqual(scored.matchedSkills, [], `${skill} matched inside ${word}`);
      assert.equal(scored.subScores.skillOverlap, 0, `${skill} scored inside ${word}`);
    }
  });

  it("still matches the whole word in the title and the description", () => {
    assert.deepEqual(score(["Rust"], "Rust Developer", "Systems work.").matchedSkills, ["Rust"]);
    assert.equal(score(["Rust"], "Rust Developer", "Systems work.").subScores.skillOverlap, 24);
    assert.equal(score(["Excel"], "Analyst", "Advanced Excel, SQL.").subScores.skillOverlap, 10);
    assert.deepEqual(score(["Java"], "Backend Engineer", "Java and Kotlin services.").matchedSkills, ["Java"]);
  });

  it("matches plurals and alias plurals", () => {
    assert.deepEqual(score(["Docker"], "Platform Engineer", "Run containers in production.").matchedSkills, ["Docker"]);
    assert.deepEqual(score(["Container"], "Platform Engineer", "Manage container clusters.").matchedSkills, ["Container"]);
    assert.deepEqual(score(["Dashboard"], "Analyst", "Build dashboards for teams.").matchedSkills, ["Dashboard"]);
  });

  it("keeps terms that end in symbols matching", () => {
    assert.deepEqual(score(["C#"], "Backend Engineer", "Build services in C# and SQL.").matchedSkills, ["C#"]);
    assert.deepEqual(score(["C#"], "Backend Engineer", "Maintain ASP.NET services.").matchedSkills, ["C#"]);
    assert.deepEqual(score(["Node.js"], "Backend Engineer", "Services on Node.js.").matchedSkills, ["Node.js"]);
  });
});

describe("scoreJobCard title-family stems", () => {
  it("matches a family stem at the start of a longer word", () => {
    const recruiting = scoreJobCard(
      { title: "Recruiting Manager", description: "Lead hiring.", postedAtIso: daysAgo(2) },
      { skills: [], headline: "Recruiter" },
      NOW,
    );
    assert.equal(recruiting.subScores.titleFamily, 22);
    const engineering = scoreJobCard(
      { title: "Engineering Lead", description: "Platform.", postedAtIso: daysAgo(2) },
      { skills: [], headline: "Software Engineer" },
      NOW,
    );
    assert.equal(engineering.subScores.titleFamily, 22);
  });

  it("does not match a family stem in the middle of a word", () => {
    const scored = scoreJobCard(
      { title: "Wholesales Clerk", description: "Records.", postedAtIso: daysAgo(2) },
      { skills: [], headline: "Sales Representative" },
      NOW,
    );
    assert.equal(scored.subScores.titleFamily, 0);
  });
});
