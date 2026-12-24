import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { cityProblem, EMPTY_FACTS, factLabels, publicFacts, publishProblems, type PublishGuide } from "../required-fields";

const NOW = new Date("2026-12-24T00:00:00Z");
const SUMMARY =
  "Two rounds for a site electrician role over two weeks, with what each panel asked and how I prepared.";

const COMPLETE: PublishGuide = {
  guideType: "full_guide",
  company: "Acme",
  role: "Electrician",
  interviewDate: "2026-10-01",
  result: "prefer_not_to_say",
  difficulty: "medium",
  experienceYears: 0,
  interviewMode: "both",
  city: "Pune",
  skills: ["Wiring"],
  summary: SUMMARY,
  rounds: [
    { name: "Practical", description: "", asked: "Wire a changeover switch" },
    { name: "Panel", description: "Three people, 30 minutes" },
  ],
  priceProblem: null,
  agreed: true,
};

const fields = (patch: Partial<PublishGuide>, opts = {}) =>
  publishProblems({ ...COMPLETE, ...patch }, { studioReady: true, factsReady: true, now: NOW, ...opts }).map(
    (problem) => problem.field,
  );

describe("what a guide needs before it is published", () => {
  it("accepts a complete guide with no optional fields", () => {
    assert.deepEqual(fields({}), []);
  });

  it("names every required field that is blank, in the order of the form", () => {
    assert.deepEqual(
      fields({
        company: " ",
        interviewDate: null,
        difficulty: null,
        interviewMode: null,
        city: "",
        role: "",
        experienceYears: null,
        result: null,
        skills: [],
        summary: "",
        rounds: [{ name: "", description: "" }],
        guideType: "single_round",
        priceProblem: "Set a price.",
        agreed: false,
      }),
      [
        "company", "interviewDate", "difficulty", "interviewMode", "city", "role", "experienceYears",
        "result", "skills", "rounds", "summary", "price", "agreement",
      ],
    );
  });

  it("wants an interview month that is real and not in the future", () => {
    assert.deepEqual(fields({ interviewDate: "2026-12-01" }), []);
    for (const interviewDate of ["2027-01-01", "October", "2026-13-01"]) {
      assert.deepEqual(fields({ interviewDate }), ["interviewDate"], interviewDate);
    }
  });

  it("takes whole years from 0 to 50", () => {
    for (const experienceYears of [-1, 51, 2.5, Number.NaN]) {
      assert.deepEqual(fields({ experienceYears }), ["experienceYears"], String(experienceYears));
    }
  });

  it("holds each round to a name and what happened or was asked", () => {
    const rounds = [COMPLETE.rounds[0]!, { name: "Panel", description: "<p></p>" }];
    assert.deepEqual(fields({ rounds }), ["rounds"]);
  });

  it("holds the round count to the guide type once the studio exists", () => {
    const rounds = [COMPLETE.rounds[0]!];
    assert.deepEqual(fields({ rounds }), ["rounds"]);
    assert.deepEqual(fields({ rounds, summary: "" }, { studioReady: false }), []);
  });

  it("names an optional number it could not save, so it is not dropped quietly", () => {
    assert.deepEqual(fields({ processWeeks: 3 }), []);
    assert.deepEqual(fields({ processWeeks: 200 }), ["processWeeks"]);
  });

  it("does not ask for fields the database cannot hold yet", () => {
    assert.deepEqual(fields({ experienceYears: null, interviewMode: null, city: "" }, { factsReady: false }), []);
  });
});

describe("city", () => {
  it("accepts place names and Remote", () => {
    for (const city of ["Remote", "Pune", "New Delhi", "St. Louis", "St.Louis", "Mt.Abu", "Thiruvananthapuram", "पुणे", "Bengaluru (Whitefield)", "Coimbatore, Tamil Nadu"]) {
      assert.equal(cityProblem(city), null, city);
    }
  });

  it("refuses contact details, links and handles", () => {
    for (const city of [
      "me@example.com",
      "Pune 9876543210",
      "call nine8 76",
      "https://example.com",
      "www.example",
      "mysite.in",
      "bit.ly/abc",
      "@ravi",
      "Pune t.me",
      "ravi at gmail dot com",
      "whatsapp me",
      "A".repeat(61),
      "mysite\u034F.com",
      "t\uFE0F.me",
      "Pune\u200B",
      "साइटे.com",
      "mysite .com",
      "mysite. com",
      "ravi at yahoo com",
      "ravi at hotmail",
      "nine eight seven six five",
    ]) {
      assert.ok(cityProblem(city), city);
    }
  });
});

describe("facts shown to the public", () => {
  it("leaves out anything a seller wrote around the checks", () => {
    assert.deepEqual(
      publicFacts({
        experience_years: 99,
        interview_mode: "phone",
        city: "call 9876543210",
        applied_via: "bribe",
        process_weeks: -3,
      }),
      { experienceYears: null, interviewMode: null, city: "", appliedVia: null, processWeeks: null },
    );
    assert.deepEqual(
      publicFacts({ experience_years: 3, interview_mode: "online", city: " Pune ", applied_via: "referral", process_weeks: 2 }),
      { experienceYears: 3, interviewMode: "online", city: "Pune", appliedVia: "referral", processWeeks: 2 },
    );
  });
});

describe("fact labels", () => {
  const facts = { experienceYears: 1, interviewMode: "in_person", city: "Pune", appliedVia: "job_site", processWeeks: 3 } as const;

  it("keeps the card to experience, mode and city, and gives the page the rest", () => {
    assert.deepEqual(factLabels(facts), ["1 year experience", "In person", "Pune"]);
    assert.deepEqual(factLabels(facts, { all: true }), [
      "1 year experience", "In person", "Pune", "Applied through a job site", "3 weeks to result",
    ]);
  });

  it("says nothing for a guide without them", () => {
    assert.deepEqual(factLabels(undefined), []);
    assert.deepEqual(factLabels(EMPTY_FACTS, { all: true }), []);
    assert.deepEqual(factLabels({ ...EMPTY_FACTS, experienceYears: 0, processWeeks: 0 }, { all: true }), [
      "Fresher at the time", "Under a week to result",
    ]);
  });
});

describe("the sell page", () => {
  it("turns saving off when a draft's stored values could not be read", () => {
    const page = readFileSync(new URL("../../../app/interview-vault/sell/page.tsx", import.meta.url), "utf8");
    assert.match(page, /ready: draft \? Boolean\(factRead\?\.ready\) : hasFacts/);
    assert.match(page, /ready: draft \? Boolean\(studioRead\?\.ready\) : columnsReady/);
  });
});
