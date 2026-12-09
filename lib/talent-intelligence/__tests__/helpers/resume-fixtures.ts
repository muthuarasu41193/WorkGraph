import {
  emptyResumeDocument,
  type ResumeDocument,
  type ResumeItem,
  type ResumeSection,
  type SectionType,
} from "../../../resume-studio/schema.ts";

let counter = 0;
function nextId(prefix: string): string {
  counter += 1;
  return `${prefix}${counter}`;
}

export function item(patch: Partial<Omit<ResumeItem, "bullets">> = {}, bullets: string[] = []): ResumeItem {
  return {
    id: nextId("i"),
    heading: "",
    subheading: "",
    start: "",
    end: "",
    current: false,
    tags: [],
    ...patch,
    bullets: bullets.map((text) => ({ id: nextId("b"), text })),
  };
}

export function section(type: SectionType, title: string, items: ResumeItem[], hidden = false): ResumeSection {
  return { id: nextId("s"), type, title, hidden, items };
}

export function docWith(sections: ResumeSection[], header: Partial<ResumeDocument["header"]> = {}): ResumeDocument {
  const doc = emptyResumeDocument();
  return { ...doc, header: { ...doc.header, ...header }, sections };
}

/** `count` copies of one word, so a test controls the word count exactly. */
export function words(count: number, word = "alpha"): string {
  return Array.from({ length: count }, () => word).join(" ");
}

export const FULL_HEADER = {
  name: "Zoe Carter",
  headline: "Finance manager",
  email: "zoe.carter@example.com",
  phone: "+1 415 555 0134",
  location: "Austin, TX",
} as const;

const JOB_BULLETS = [
  "Led a team of 6 analysts through the monthly close and cut the cycle from 9 days to 4 days",
  "Built a reporting model in Excel that gave every department head a clear view of spend each week",
  "Reduced vendor costs by 18% after renegotiating contracts with the five largest suppliers in the region",
];

/** A fictional resume that earns every point. */
export function strongResume(): ResumeDocument {
  return docWith(
    [
      section("summary", "Summary", [
        item({}, [
          "Finance manager with eight years of experience in month-end close, budgeting and vendor management for mid-size companies. " +
            "Comfortable leading small teams, explaining numbers to non-finance colleagues and improving processes that waste time.",
        ]),
      ]),
      section("experience", "Experience", [
        item({ heading: "Finance Manager", subheading: "Northwind", start: "2021-01", current: true }, JOB_BULLETS),
        item({ heading: "Senior Analyst", subheading: "Contoso", start: "2017-06", end: "2020-12" }, JOB_BULLETS),
        item({ heading: "Analyst", subheading: "Fabrikam", start: "2014-02", end: "2017-05" }, JOB_BULLETS),
      ]),
      section("education", "Education", [
        item({ heading: "BSc Accounting", subheading: "State University", start: "2010-09", end: "2014-01" }),
      ]),
      section("skills", "Skills", [item({ tags: ["Excel", "Budgeting", "SQL", "Forecasting", "Audit"] })]),
    ],
    FULL_HEADER,
  );
}

/** A fictional resume that misses most checks. */
export function weakResume(): ResumeDocument {
  return docWith(
    [
      section("summary", "About me", [item({}, [words(200)])]),
      section("experience", "My Journey", [item({ heading: "Dev" }, ["Responsible for stuff", "Worked on things"])]),
    ],
    { name: "Zoe Carter" },
  );
}
