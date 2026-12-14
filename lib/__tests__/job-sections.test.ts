import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { experienceYears, parseJobSections } from "../job-sections";

const POSTING = [
  "We build tools.",
  "What you'll do",
  "• Ship features",
  "- Fix bugs",
  "Requirements:",
  "• 5+ years of software experience",
  "ABOUT THE TEAM",
  "Small and friendly.",
].join("\n");

describe("parseJobSections", () => {
  it("splits a posting at its own headings and keeps bullets", () => {
    assert.deepEqual(parseJobSections(POSTING), [
      { title: null, blocks: [{ bullet: false, text: "We build tools." }] },
      { title: "What you'll do", blocks: [{ bullet: true, text: "Ship features" }, { bullet: true, text: "Fix bugs" }] },
      { title: "Requirements", blocks: [{ bullet: true, text: "5+ years of software experience" }] },
      { title: "ABOUT THE TEAM", blocks: [{ bullet: false, text: "Small and friendly." }] },
    ]);
  });

  it("does not take an ordinary sentence for a heading", () => {
    const sections = parseJobSections("You have strong communication skills and care about requirements.\nBenefits are great!");
    assert.equal(sections.length, 1);
    assert.equal(sections[0].title, null);
  });

  it("reads feed markup the same way", () => {
    const raw = "&lt;p&gt;Hello &lt;b&gt;there&lt;/b&gt;&lt;/p&gt;&lt;h2&gt;Perks &amp;amp; Benefits&lt;/h2&gt;&lt;ul&gt;&lt;li&gt;&lt;p&gt;Health&lt;/p&gt;&lt;/li&gt;&lt;/ul&gt;";
    assert.deepEqual(parseJobSections(raw), [
      { title: null, blocks: [{ bullet: false, text: "Hello there" }] },
      { title: "Perks & Benefits", blocks: [{ bullet: true, text: "Health" }] },
    ]);
  });

  it("drops a feed's tag line and keeps flat text whole", () => {
    assert.deepEqual(parseJobSections("Tags: a, b\nOne long description with no breaks at all."), [
      { title: null, blocks: [{ bullet: false, text: "One long description with no breaks at all." }] },
    ]);
    assert.deepEqual(parseJobSections(""), []);
  });
});

describe("experienceYears", () => {
  it("reads the years a posting asks for", () => {
    assert.equal(experienceYears("5+ years of software experience"), 5);
    assert.equal(experienceYears("Requires 3-5 years' experience"), 3);
    assert.equal(experienceYears("10 yrs of hands-on engineering experience"), 10);
  });

  it("says nothing when the posting does not", () => {
    assert.equal(experienceYears("We have grown for 12 years."), null);
    assert.equal(experienceYears("Over 100 years of experience as a company"), null);
    assert.equal(experienceYears(""), null);
  });
});
