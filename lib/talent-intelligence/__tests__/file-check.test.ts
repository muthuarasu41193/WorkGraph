import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { emptyResumeDocument, type ResumeDocument } from "../../resume-studio/schema.ts";
import { checkResumeFile, type FileCheckId, type FileCheckResult } from "../services/ats-analyzer.ts";
import { FULL_HEADER, docWith, item, section, strongResume, weakResume, words } from "./helpers/resume-fixtures.ts";

const ORDER: FileCheckId[] = ["contact", "experience", "bullets", "skills", "summary", "education", "dates", "length"];
const MAX: Record<FileCheckId, number> = {
  contact: 15,
  experience: 25,
  bullets: 20,
  skills: 10,
  summary: 10,
  education: 10,
  dates: 5,
  length: 5,
};

function part(result: FileCheckResult, id: FileCheckId) {
  const found = result.sections.find((entry) => entry.id === id);
  assert.ok(found, `section ${id} missing`);
  return found;
}

function points(doc: ResumeDocument, id: FileCheckId): number {
  return part(checkResumeFile(doc), id).points;
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as object)) deepFreeze(child);
  }
  return value;
}

const withHeader = (header: Partial<ResumeDocument["header"]>) => docWith([], { ...FULL_HEADER, ...header });
const summaryOf = (text: string, hidden = false) => docWith([section("summary", "Summary", [item({}, [text])], hidden)]);

describe("checkResumeFile shape", () => {
  it("empty document scores 0 with eight sections in spec order and max total 100", () => {
    const result = checkResumeFile(emptyResumeDocument());
    assert.equal(result.score, 0);
    assert.deepEqual(result.sections.map((entry) => entry.id), ORDER);
    assert.equal(result.sections.reduce((sum, entry) => sum + entry.max, 0), 100);
    for (const entry of result.sections) assert.equal(entry.max, MAX[entry.id]);
  });

  it("same input twice gives deep-equal results and a deep-frozen input is not mutated", () => {
    const doc = deepFreeze(strongResume());
    assert.deepEqual(checkResumeFile(doc), checkResumeFile(doc));
  });
});

describe("contact", () => {
  it("name, email, phone and location give 15", () => {
    assert.equal(points(withHeader({}), "contact"), 15);
  });

  it("each missing field removes its 4, 4, 4 or 3", () => {
    assert.equal(points(withHeader({ name: "" }), "contact"), 11);
    assert.equal(points(withHeader({ email: "" }), "contact"), 11);
    assert.equal(points(withHeader({ phone: "" }), "contact"), 11);
    assert.equal(points(withHeader({ location: "" }), "contact"), 12);
  });

  it("a spaces-only name counts as missing", () => {
    assert.equal(points(withHeader({ name: "   " }), "contact"), 11);
  });

  it("an email that is not an address counts as missing", () => {
    assert.equal(points(withHeader({ email: "zoe at example" }), "contact"), 11);
  });

  it("a phone with 6 digits fails and 10 digits passes", () => {
    assert.equal(points(withHeader({ phone: "12 34 56" }), "contact"), 11);
    assert.equal(points(withHeader({ phone: "(415) 555-0134" }), "contact"), 15);
  });
});

describe("summary", () => {
  it("60 words give 10", () => {
    const result = checkResumeFile(summaryOf(words(60)));
    assert.equal(part(result, "summary").points, 10);
    assert.equal(part(result, "summary").status, "good");
  });

  it("120 words give 5", () => {
    assert.equal(points(summaryOf(words(120)), "summary"), 5);
  });

  it("one 200-word paragraph gives 0, status critical, and the observation names the length", () => {
    const entry = part(checkResumeFile(summaryOf(words(200))), "summary");
    assert.equal(entry.points, 0);
    assert.equal(entry.status, "critical");
    assert.ok(entry.observation.includes("200"));
  });

  it("no summary gives 0", () => {
    assert.equal(points(docWith([]), "summary"), 0);
  });
});

describe("education", () => {
  it("one item with a heading gives 10", () => {
    const doc = docWith([section("education", "Education", [item({ heading: "BSc Accounting" })])]);
    assert.equal(points(doc, "education"), 10);
  });

  it("a spaces-only heading gives 0", () => {
    const doc = docWith([section("education", "Education", [item({ heading: "   " })])]);
    assert.equal(points(doc, "education"), 0);
  });
});

describe("skills", () => {
  it("tags Excel, excel and SQL are 2 distinct and give 5", () => {
    const doc = docWith([section("skills", "Skills", [item({ tags: ["Excel", "excel", " SQL "] })])]);
    assert.equal(points(doc, "skills"), 5);
  });

  it("three distinct tags give 10", () => {
    const doc = docWith([section("skills", "Skills", [item({ tags: ["Excel", "SQL", "Audit"] })])]);
    assert.equal(points(doc, "skills"), 10);
  });

  it("no tags give 0 and critical", () => {
    const entry = part(checkResumeFile(docWith([section("skills", "Skills", [item({ tags: [] })])])), "skills");
    assert.equal(entry.points, 0);
    assert.equal(entry.status, "critical");
  });
});

describe("hidden sections", () => {
  it("hidden summary, skills and education sections with full content each score 0", () => {
    const doc = docWith([
      section("summary", "Summary", [item({}, [words(40)])], true),
      section("skills", "Skills", [item({ tags: ["Excel", "SQL", "Audit"] })], true),
      section("education", "Education", [item({ heading: "BSc Accounting" })], true),
    ]);
    assert.equal(points(doc, "summary"), 0);
    assert.equal(points(doc, "skills"), 0);
    assert.equal(points(doc, "education"), 0);
  });
});

const job = (patch: Parameters<typeof item>[0] = {}) =>
  item({ heading: "Finance Manager", subheading: "Northwind", start: "2021-01", end: "2023-02", ...patch });
const jobsDoc = (...items: ReturnType<typeof item>[]) => docWith([section("experience", "Experience", items)]);

describe("experience", () => {
  it("2 of 2 complete items give 25", () => {
    assert.equal(points(jobsDoc(job(), job()), "experience"), 25);
  });

  it("1 of 2 complete gives 13", () => {
    assert.equal(points(jobsDoc(job(), job({ subheading: "" })), "experience"), 13);
  });

  it("a current role with a blank end is complete", () => {
    assert.equal(points(jobsDoc(job({ end: "", current: true })), "experience"), 25);
  });

  it("a non-current role with a blank end is incomplete", () => {
    assert.equal(points(jobsDoc(job({ end: "" })), "experience"), 0);
  });

  it("a spaces-only company is incomplete", () => {
    assert.equal(points(jobsDoc(job({ subheading: "   " })), "experience"), 0);
  });

  it("no items give 0 and critical", () => {
    const entry = part(checkResumeFile(docWith([])), "experience");
    assert.equal(entry.points, 0);
    assert.equal(entry.status, "critical");
  });

  it("items in a hidden experience section are ignored", () => {
    const doc = docWith([section("experience", "Experience", [job()], true)]);
    assert.equal(points(doc, "experience"), 0);
  });
});

const datedDoc = (...dates: Array<[string, string, boolean?]>) =>
  docWith([
    section(
      "experience",
      "Experience",
      dates.map(([start, end, current]) => job({ start, end, current: current ?? false })),
    ),
  ]);

describe("dates", () => {
  it('"Jan 2020" and "2020-03" are the same style and give 5', () => {
    assert.equal(points(datedDoc(["Jan 2020", "2020-03"]), "dates"), 5);
  });

  it('"2020" next to "2020-03" is mixed and gives 0', () => {
    assert.equal(points(datedDoc(["2020", "2020-03"]), "dates"), 0);
  });

  it('free text like "last summer" gives 0', () => {
    assert.equal(points(datedDoc(["last summer", "2021-01"]), "dates"), 0);
  });

  it("no dates give 0", () => {
    assert.equal(points(docWith([]), "dates"), 0);
  });

  it("the end of a current role is skipped", () => {
    assert.equal(points(datedDoc(["2021-01", "whenever", true]), "dates"), 5);
  });

  it("year-only education next to month-year jobs is consistent (seeded resumes look like this)", () => {
    const doc = docWith([
      section("experience", "Experience", [job()]),
      section("education", "Education", [item({ heading: "BSc", start: "2013", end: "2017" })]),
    ]);
    assert.equal(points(doc, "dates"), 5);
  });

  it("education that mixes styles within itself is not consistent", () => {
    const doc = docWith([
      section("experience", "Experience", [job()]),
      section("education", "Education", [item({ heading: "BSc", start: "2013", end: "2017-05" })]),
    ]);
    assert.equal(points(doc, "dates"), 0);
  });

  it("mixed and unreadable dates get different messages", () => {
    const mixed = part(checkResumeFile(datedDoc(["2020", "2020-03"])), "dates");
    const unreadable = part(checkResumeFile(datedDoc(["last summer", "2021-01"])), "dates");
    assert.ok(!mixed.observation.includes("cannot place"));
    assert.ok(unreadable.observation.includes("cannot place"));
  });

  it("full month names, lowercase, Sept, a trailing dot and 03/2019 are month-year", () => {
    assert.equal(points(datedDoc(["January 2019", "March 2022"]), "dates"), 5);
    assert.equal(points(datedDoc(["jan 2019", "mar 2022"]), "dates"), 5);
    assert.equal(points(datedDoc(["Sept 2019", "Mar. 2022"]), "dates"), 5);
    assert.equal(points(datedDoc(["03/2019", "2022-05"]), "dates"), 5);
  });

  it("a whole range typed into the start field is a printed range and counts as one style", () => {
    assert.equal(points(datedDoc(["Jan 2019 - Mar 2022", ""], ["Mar 2015 - Dec 2018", ""]), "dates"), 5);
  });

  it('an end typed as "Present" on a non-current role is skipped', () => {
    assert.equal(points(datedDoc(["2021-01", "Present"]), "dates"), 5);
    assert.equal(points(jobsDoc(job({ end: "Present" })), "experience"), 25);
  });
});

describe("what the page prints", () => {
  it("a range typed into the start field with no end counts as a complete role", () => {
    assert.equal(points(jobsDoc(job({ start: "Jan 2019 - Mar 2022", end: "" }), job({ start: "2015 - 2018", end: "" })), "experience"), 25);
  });

  it("a blank item added in the editor does not count as an incomplete role", () => {
    assert.equal(points(jobsDoc(job(), item()), "experience"), 25);
  });

  it("a section whose items are all blank is ignored by the names check", () => {
    const doc = docWith([
      section("education", "Education", [item({ heading: "BSc" }, [words(200)])]),
      section("experience", "My Journey", [item()]),
    ]);
    assert.equal(points(doc, "length"), 5);
  });

  it("a hidden section with a non-standard title does not cost the names points", () => {
    const doc = docWith([
      section("experience", "Experience", [item({}, [words(200)])]),
      section("experience", "My Journey", [item({ heading: "x" })], true),
    ]);
    assert.equal(points(doc, "length"), 5);
  });
});

const GOOD = "Led a team of 6 analysts through the monthly close and cut the cycle from 9 days to 4 days";
const bulletsDoc = (...texts: string[]) =>
  docWith([section("experience", "Experience", [job({}), item({ heading: "Analyst" }, texts)])]);

describe("bullets", () => {
  it("5 verb-first bullets, 2 with numbers, 8 to 20 words each, give 20", () => {
    const doc = bulletsDoc(
      GOOD,
      "Built a weekly reporting model for 14 department heads and their direct teams",
      "Managed the vendor list and the yearly contract renewals for the whole company",
      "Created a short training guide for new analysts joining the finance team",
      "Improved the review process so that errors were found before month end",
    );
    assert.equal(points(doc, "bullets"), 20);
  });

  it('"Responsible for ..." is not action-first', () => {
    assert.equal(points(bulletsDoc(GOOD, "Responsible for the budget of 3 regions across the finance team"), "bullets"), 17);
  });

  it('"Worked on ..." is not action-first although it ends in ed', () => {
    assert.equal(points(bulletsDoc(GOOD, "Worked on invoices for 12 clients across the whole region this year"), "bullets"), 17);
  });

  it('"• Led ..." is judged on "Led"', () => {
    assert.equal(points(bulletsDoc(GOOD, "• Led a team of 4 analysts through the quarterly close process"), "bullets"), 20);
  });

  it('"- reduced ..." is action-first and has a result', () => {
    assert.equal(points(bulletsDoc(GOOD, "- reduced close time by 30% across the whole finance department"), "bullets"), 20);
  });

  it('Word-style markers "▪", "●", "1." and "2)" are skipped before the verb check', () => {
    for (const marker of ["▪", "●", "1.", "2)"]) {
      assert.equal(points(bulletsDoc(GOOD, `${marker} Led a team of 4 analysts through the quarterly close process`), "bullets"), 20, marker);
    }
  });

  it("a bullet that starts with a number keeps it (6 analysts ...)", () => {
    assert.equal(points(bulletsDoc(GOOD, "6 analysts reported to me during the quarterly close process"), "bullets"), 17);
  });

  it("a marker does not count as a word towards the minimum length", () => {
    assert.equal(points(bulletsDoc(GOOD, "- Led a team of five"), "bullets"), 18);
  });

  it("a 3-word and a 40-word bullet fail the length check", () => {
    assert.equal(points(bulletsDoc(GOOD, "Led 4 people"), "bullets"), 18);
    assert.equal(points(bulletsDoc(GOOD, `Led ${words(38, "team")} 3`), "bullets"), 18);
  });

  it("no number in any bullet gives at most 14", () => {
    const plain = "Led the finance team through the monthly close process each period";
    assert.equal(points(bulletsDoc(plain, plain), "bullets"), 14);
  });

  it("a bullet that starts with a non-Latin word does not throw", () => {
    assert.doesNotThrow(() => checkResumeFile(bulletsDoc("Руководил командой из 5 человек в течение трёх лет")));
  });

  it("empty and spaces-only bullets are ignored", () => {
    assert.equal(points(bulletsDoc(GOOD, "   ", ""), "bullets"), 20);
  });

  it("no bullets give 0 and critical", () => {
    const entry = part(checkResumeFile(docWith([])), "bullets");
    assert.equal(entry.points, 0);
    assert.equal(entry.status, "critical");
  });

  it("projects bullets count and education bullets do not", () => {
    const projects = docWith([section("projects", "Projects", [item({ heading: "Close tool" }, [GOOD, GOOD])])]);
    const education = docWith([section("education", "Education", [item({ heading: "BSc" }, [GOOD, GOOD])])]);
    assert.equal(points(projects, "bullets"), 20);
    assert.equal(points(education, "bullets"), 0);
  });
});

const proseDoc = (count: number, title = "Experience") =>
  docWith([section("experience", title, [item({}, [words(count)])])]);

describe("length", () => {
  it("150 words lose the 3 length points and keep the 2 for section names", () => {
    assert.equal(points(proseDoc(150), "length"), 2);
  });

  it("1300 words lose the length points", () => {
    assert.equal(points(proseDoc(1300), "length"), 2);
  });

  it("exactly 200 and exactly 1200 words keep them", () => {
    assert.equal(points(proseDoc(200), "length"), 5);
    assert.equal(points(proseDoc(1200), "length"), 5);
  });

  it("words in hidden sections do not count", () => {
    const doc = docWith([section("experience", "Experience", [item({}, [words(150)])]), section("custom", "Extra", [item({}, [words(100)])], true)]);
    assert.equal(points(doc, "length"), 2);
  });
});

describe("section names", () => {
  it('"Work Experience", "Education" and "Technical Skills" are standard', () => {
    const doc = docWith([
      section("experience", "Work Experience", [item({ heading: "x" })]),
      section("education", " education ", [item({ heading: "x" })]),
      section("skills", "Technical Skills", [item({ tags: ["x"] })]),
    ]);
    assert.equal(points(doc, "length"), 2);
  });

  it('"My Journey" as an experience title loses the 2 points', () => {
    assert.equal(points(proseDoc(200, "My Journey"), "length"), 3);
  });

  it('a custom section titled "Volunteering" is ignored', () => {
    const doc = docWith([section("experience", "Experience", [item({}, [words(200)])]), section("custom", "Volunteering", [])]);
    assert.equal(points(doc, "length"), 5);
  });

  it("no visible sections gives 0", () => {
    assert.equal(points(docWith([section("experience", "Experience", [], true)]), "length"), 0);
  });
});

describe("whole document", () => {
  it("the strong resume scores exactly 100 and every section is good", () => {
    const result = checkResumeFile(strongResume());
    assert.equal(result.score, 100);
    for (const entry of result.sections) assert.equal(entry.status, "good", entry.id);
  });

  it("the weak resume scores below 40 with at least four sections that are not good", () => {
    const result = checkResumeFile(weakResume());
    assert.ok(result.score < 40, `score ${result.score}`);
    assert.ok(result.sections.filter((entry) => entry.status !== "good").length >= 4);
  });

  it("a document at every schema cap returns an integer from 0 to 100", () => {
    const types = ["summary", "experience", "education", "skills", "projects", "certifications", "custom"] as const;
    const big = docWith(
      Array.from({ length: 20 }, (_, at) =>
        section(
          types[at % types.length],
          at % 2 ? "Experience" : "Notes",
          Array.from({ length: 50 }, () =>
            item({ heading: "Role", subheading: "Co", start: "2020-01", end: "2021-01", tags: ["a", "b", "c"] }, Array.from({ length: 20 }, () => GOOD)),
          ),
        ),
      ),
      FULL_HEADER,
    );
    const { score } = checkResumeFile(big);
    assert.ok(Number.isInteger(score) && score >= 0 && score <= 100, `score ${score}`);
  });

  it("score equals the sum of section points and no section exceeds its max", () => {
    for (const doc of [emptyResumeDocument(), strongResume(), weakResume()]) {
      const result = checkResumeFile(doc);
      assert.equal(result.score, result.sections.reduce((sum, entry) => sum + entry.points, 0));
      for (const entry of result.sections) {
        assert.ok(entry.points >= 0 && entry.points <= entry.max);
        assert.ok(Number.isInteger(entry.points));
      }
    }
  });
});
