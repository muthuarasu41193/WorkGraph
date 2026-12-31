import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { experienceYears, parseJobPosting, parseJobSections } from "../job-sections";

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

describe("a posting stored as one long line", () => {
  const sentence = "We deliver groceries to customers across several markets every single day. ";
  const flat =
    `Category: Customer Support (customer-support) Type: Full-time About Us ${sentence.repeat(6)}` +
    `What You'll Do: ${sentence.repeat(3)}Requirements ${sentence.repeat(2)}`;

  it("lists the source's own fields apart from the text", () => {
    assert.deepEqual(parseJobPosting(flat).details, [
      { label: "Category", value: "Customer Support" },
      { label: "Job type", value: "Full-time" },
    ]);
  });

  it("splits at headings and into short paragraphs without changing the words", () => {
    const { sections } = parseJobPosting(flat);
    assert.deepEqual(sections.map((s) => s.title), ["About Us", "What You'll Do", "Requirements"]);
    assert.ok(sections[0].blocks.length > 1);
    assert.ok(sections.every((s) => s.blocks.every((b) => b.text.length <= 400)));
    assert.equal(sections[0].blocks.map((b) => b.text).join(" "), sentence.repeat(6).trim());
  });

  it("reads list-style field values and inline bullets", () => {
    const parsed = parseJobPosting(
      `Industry: ['Finance & Accounting'] Type: ['Full-Time'] Level: Senior Who We Are ${sentence.repeat(8)}• Ship • Test`,
    );
    assert.deepEqual(parsed.details.map((d) => d.value), ["Finance & Accounting", "Full-Time", "Senior"]);
    assert.equal(parsed.sections[0].title, "Who We Are");
    assert.deepEqual(parsed.sections[0].blocks.slice(-2), [{ bullet: true, text: "Ship" }, { bullet: true, text: "Test" }]);
  });

  it("leaves a field it cannot find the end of in the text", () => {
    const parsed = parseJobPosting(`Tags: Operations ${sentence.repeat(10)}`);
    assert.deepEqual(parsed.details, []);
    assert.ok(parsed.sections[0].blocks[0].text.startsWith("Tags: Operations"));
  });

  it("keeps the source fields of a posting that already has lines", () => {
    const parsed = parseJobPosting("Tags: IT, Support\nTypes: Full Time\nAbout the role\nRun the desk.");
    assert.deepEqual(parsed.details, [
      { label: "Tags", value: "IT, Support" },
      { label: "Job type", value: "Full Time" },
    ]);
    assert.equal(parsed.sections[0].title, "About the role");
  });
});

describe("a flattened posting's teaser and headings", () => {
  const body = "We believe the future will be reshaped by better tools for every team we serve. ".repeat(8);

  it("drops a teaser that the full text repeats", () => {
    const parsed = parseJobPosting(`Who We Are At OKX, we believe the future… Who We Are At OKX , we believe the future is open. ${body}`);
    assert.equal(parsed.sections[0].title, "Who We Are");
    assert.ok(parsed.sections[0].blocks[0].text.startsWith("At OKX , we believe"));
  });

  it("finds the other headings boards use", () => {
    const parsed = parseJobPosting(`${body}What You'll Be Doing Own it. ${body}Perks & Benefits Good pay. ${body}`);
    assert.deepEqual(parsed.sections.map((s) => s.title), [null, "What You'll Be Doing", "Perks & Benefits"]);
  });
});
