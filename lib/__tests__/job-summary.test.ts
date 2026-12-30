import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { APPLY_LABEL, jobSourceName } from "../job-apply";
import { buildJobSummary, textLines, sanitizeJobDescription } from "../job-summary";
import { matchReason } from "../job-match-reason";

const FIRSTWORK =
  "Tags: Sales Types: Full Time About Firstwork Firstwork exists so that every frontline worker can find a better shift.";

describe("sanitizeJobDescription", () => {
  it("strips Tags, Types, and About {Company} from a real source blurb", () => {
    const cleaned = sanitizeJobDescription(FIRSTWORK, "Firstwork");
    assert.equal(cleaned.includes("Tags:"), false);
    assert.equal(cleaned.includes("Types:"), false);
    assert.equal(cleaned.startsWith("About "), false);
    assert.equal(
      cleaned,
      "Firstwork exists so that every frontline worker can find a better shift.",
    );
  });
});

describe("sanitizeJobDescription with real feed text", () => {
  it("keeps the posting when nothing marks where the tag list ends", () => {
    const raw = "Tags: Remote, Online Marketing Types: teamleitung 100 % Remote | Vollzeit. Stell dir vor, du gestaltest die Produktseite.";
    const cleaned = sanitizeJobDescription(raw, "Sectionheroes");
    assert.ok(cleaned.includes("Stell dir vor, du gestaltest die Produktseite."));
    assert.ok(cleaned.includes("Vollzeit"));
  });

  it("does not cut at the word about inside a sentence", () => {
    const raw = "Tags: Sales Types: Full Time We care about our clients and you will too.";
    assert.ok(sanitizeJobDescription(raw, "Acme").includes("We care about our clients"));
  });

  it("turns encoded HTML into plain text and drops the tag line before it", () => {
    const raw =
      "Tags: Account/Client Services &lt;p style=&quot;text-align: center;&quot;&gt;&lt;strong&gt;Social - Account Director&amp;nbsp;&lt;br&gt;&lt;/strong&gt;&lt;/p&gt; &lt;p&gt;&lt;strong&gt;About Ogilvy:&lt;/strong&gt;&lt;/p&gt; &lt;p&gt;Ogilvy UK creates ideas &amp;amp; more.&lt;/p&gt;";
    assert.equal(sanitizeJobDescription(raw, "Ogilvy UK"), "Social - Account Director About Ogilvy: Ogilvy UK creates ideas & more.");
  });

  it("removes real tags, scripts and a tag cut off at the end, but keeps a less-than sign", () => {
    const raw = '<div><script>track()</script>Response time &lt; 2s &#8211; G&ouml;ttingen&#x2e;</div><p class="x';
    assert.equal(sanitizeJobDescription(raw), "Response time < 2s – Göttingen.");
  });
});

describe("buildJobSummary", () => {
  it("uses a generated summary and marks it as AI when one exists", () => {
    const summary = buildJobSummary({
      description: FIRSTWORK,
      company: "Firstwork",
      generatedSummary: "AI wrote this shorter pitch for the role.",
    });
    assert.equal(summary?.kind, "ai");
    assert.equal(summary?.text, "AI wrote this shorter pitch for the role.");
  });

  it("falls back to the sanitized description, capped at 160 characters", () => {
    const long = `${FIRSTWORK} ${"word ".repeat(80)}`;
    const summary = buildJobSummary({ description: long, company: "Firstwork" });
    assert.equal(summary?.kind, "excerpt");
    assert.ok(summary);
    assert.ok(summary.text.length <= 160);
    assert.equal(summary.text.includes("Tags:"), false);
  });
});

describe("apply button and source name", () => {
  it("labels the button Apply whatever the source", () => {
    assert.equal(APPLY_LABEL, "Apply");
  });

  it("names the board, the employer on their own site, or the apply host", () => {
    assert.equal(jobSourceName("lever", "Acme"), "Lever");
    assert.equal(jobSourceName("workgraph", "Firstwork"), "Firstwork");
    assert.equal(jobSourceName("other", "Firstwork", "https://boards.greenhouse.io/firstwork/jobs/1"), "greenhouse.io");
  });
});

describe("matchReason", () => {
  it("states how many profile skills overlapped", () => {
    assert.equal(matchReason(4, 9), "Matches 4 of 9 skills");
    assert.equal(matchReason(0, 9), "Matches 0 of 9 skills");
  });
});

describe("textLines", () => {
  it("keeps paragraphs, list items and the source's field lines apart", () => {
    const raw = "Tags: IT\n\nTypes: Full Time\n\n<h2>Company\nOverview</h2><p>We deliver   food.</p><ul><li>Fix things</li></ul>";
    assert.deepEqual(textLines(raw), ["Tags: IT", "Types: Full Time", "Company Overview", "We deliver food.", "• Fix things"]);
  });
});
