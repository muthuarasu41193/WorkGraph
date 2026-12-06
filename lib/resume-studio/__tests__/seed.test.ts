import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Profile } from "../../types.ts";
import { RESUME_LIMITS, resumeDocumentSchema, type ResumeDocument } from "../schema.ts";
import { seedResumeDocument, splitBullets } from "../seed.ts";

function counter() {
  let n = 0;
  return () => `id${++n}`;
}

const cv = (value: string) => ({ value, confidence: 0.9 });

/** A parsed resume that passes normalizedResumeSchema. */
function snapshot(): Record<string, unknown> {
  return {
    schema_version: "resume-intelligence-v1",
    identity: {
      full_name: cv("Zoë Carter"),
      email: cv("zoe@example.test"),
      phone: cv("+1 555 0100"),
      location: cv("Pune, India"),
      headline: cv("Finance Manager"),
      linkedin_url: cv("linkedin.com/in/zoe"),
      github_url: null,
      website_url: cv("javascript:alert(1)"),
    },
    professional_summary: cv("Finance leader with a focus on month-end close."),
    target_roles: [],
    skills: [
      { skill: "Financial modeling", confidence: 0.9 },
      { skill: "Budgeting", confidence: 0.9 },
      { skill: "budgeting", confidence: 0.8 },
    ],
    technical_skills: [],
    soft_skills: [],
    experience: [
      {
        title: "Finance Manager",
        company: "Northwind Traders",
        duration: "Jan 2021 - Present",
        description: "• Cut month-end close from 9 days to 4\n• Led a team of 5 analysts",
        start_date: "2021-01",
        end_date: null,
        is_current: true,
        confidence: 0.9,
      },
      {
        title: "Senior Accountant",
        company: "Contoso Ltd",
        duration: "Mar 2018 - Dec 2020",
        description: "Prepared consolidated statements for audit.",
        start_date: "2018-03",
        end_date: "2020-12",
        is_current: false,
        confidence: 0.9,
      },
    ],
    education: [
      {
        degree: "B.Com",
        institution: "Pune University",
        year: "2017",
        start_year: null,
        end_year: null,
        confidence: 0.9,
      },
    ],
    certifications: [{ name: "CPA", confidence: 0.9 }],
    projects: [{ name: "Close automation", description: "Built a reconciliation workbook.", confidence: 0.9 }],
    achievements: [],
    industries: [],
    locations: [],
    years_of_experience: null,
    career_timeline: [],
    seniority: null,
    employment_preferences: { location_mode: null, job_types: [], willing_to_relocate: null, notes: [] },
    quality: { overall_score: 70, completeness: 70, indicators: [], estimate_disclaimer: "An estimate." },
  };
}

function profile(overrides: Partial<Profile> = {}): Profile {
  return {
    id: "u1",
    full_name: "Ravi Menon",
    email: "ravi@example.test",
    headline: "Sales Lead",
    phone: "+91 98765 43210",
    location: "Bengaluru",
    summary: "Sales lead.",
    photo_url: null,
    years_of_experience: 6,
    skills: ["Negotiation", "Salesforce"],
    education: [{ degree: "MBA", institution: "IIM Indore", year: "2016" }],
    work_experience: [
      { title: "Account Executive", company: "Fabrikam", duration: "2019 - 2023", description: "Closed 40 deals." },
    ],
    certifications: ["Salesforce Admin"],
    linkedin_url: null,
    github_url: null,
    website_url: null,
    stackoverflow_url: null,
    resume_url: null,
    resume_raw_text: null,
    ats_score: null,
    ats_feedback: null,
    profile_completeness: 50,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function emptyProfile(): Profile {
  return profile({
    full_name: null,
    email: null,
    headline: null,
    phone: null,
    location: null,
    summary: null,
    skills: [],
    education: [],
    work_experience: [],
    certifications: [],
  });
}

function textOf(doc: ResumeDocument): string[] {
  const out: string[] = Object.entries(doc.header).flatMap(([, v]) =>
    typeof v === "string" ? [v] : v.map((l) => l.url),
  );
  for (const section of doc.sections) {
    for (const item of section.items) {
      out.push(item.heading, item.subheading, item.start, item.end, ...item.tags);
      for (const bullet of item.bullets) out.push(bullet.text);
    }
  }
  return out;
}

describe("splitBullets", () => {
  it("splits on newlines, bullet glyphs, dashes and asterisks, trims, drops empties", () => {
    const text = "• One\n- Two\n* Three\n\n   \nFour  ";
    assert.deepEqual(splitBullets(text), ["One", "Two", "Three", "Four"]);
  });

  it("splits a line that holds several inline bullet glyphs", () => {
    assert.deepEqual(splitBullets("• Alpha • Beta • Gamma"), ["Alpha", "Beta", "Gamma"]);
  });

  it("keeps one paragraph as one bullet and does not split on a full stop", () => {
    const text = "Built the model. Reduced cost by 12% in 2022. Trained three analysts.";
    assert.deepEqual(splitBullets(text), [text]);
  });

  it("does not treat a hyphen inside a line or a range as a marker", () => {
    assert.deepEqual(splitBullets("Worked 2019 - 2021 on a cross-team project"), [
      "Worked 2019 - 2021 on a cross-team project",
    ]);
  });

  it("splits text over the bullet cap at sentence boundaries without losing words", () => {
    const sentence = "Reviewed the ledger and reconciled every account with care. ";
    const text = sentence.repeat(20).trim();
    assert.ok(text.length > RESUME_LIMITS.bulletText);
    const parts = splitBullets(text);
    assert.ok(parts.length > 1);
    for (const part of parts) assert.ok(part.length <= RESUME_LIMITS.bulletText);
    assert.equal(parts.join(" "), text);
  });

  it("splits one unbroken run over the cap at a space, never inside a word", () => {
    const text = "word ".repeat(300).trim();
    const parts = splitBullets(text);
    for (const part of parts) assert.ok(part.length <= RESUME_LIMITS.bulletText);
    assert.equal(parts.join(" "), text);
  });

  it("returns nothing for empty or whitespace text", () => {
    assert.deepEqual(splitBullets(""), []);
    assert.deepEqual(splitBullets("  \n  "), []);
  });
});

describe("seedResumeDocument", () => {
  it("uses the parsed snapshot when it parses", () => {
    const doc = seedResumeDocument({ snapshot: snapshot(), profile: profile(), newId: counter() });

    assert.equal(doc.header.name, "Zoë Carter");
    assert.equal(doc.header.headline, "Finance Manager");
    assert.equal(doc.header.email, "zoe@example.test");
    assert.deepEqual(
      doc.sections.map((s) => s.type),
      ["summary", "experience", "education", "skills", "projects", "certifications"],
    );

    const experience = doc.sections.find((s) => s.type === "experience");
    assert.ok(experience);
    assert.equal(experience.items.length, 2);
    const [current, past] = experience.items;
    assert.equal(current.heading, "Finance Manager");
    assert.equal(current.subheading, "Northwind Traders");
    assert.equal(current.start, "2021-01");
    assert.equal(current.end, "");
    assert.equal(current.current, true);
    assert.deepEqual(
      current.bullets.map((b) => b.text),
      ["Cut month-end close from 9 days to 4", "Led a team of 5 analysts"],
    );
    assert.equal(past.end, "2020-12");
    assert.equal(past.current, false);
    assert.deepEqual(
      past.bullets.map((b) => b.text),
      ["Prepared consolidated statements for audit."],
    );
  });

  it("adds https to a bare link and drops an unsafe one", () => {
    const doc = seedResumeDocument({ snapshot: snapshot(), profile: null, newId: counter() });
    assert.deepEqual(doc.header.links, [{ label: "LinkedIn", url: "https://linkedin.com/in/zoe" }]);
  });

  it("de-duplicates skills case-insensitively and keeps their order", () => {
    const doc = seedResumeDocument({ snapshot: snapshot(), profile: null, newId: counter() });
    const skills = doc.sections.find((s) => s.type === "skills");
    assert.ok(skills);
    assert.deepEqual(skills.items[0].tags, ["Financial modeling", "Budgeting"]);
  });

  it("falls back to the profile when the snapshot is {} or invalid", () => {
    for (const bad of [{}, null, undefined, "x", { schema_version: "nope" }]) {
      const doc = seedResumeDocument({ snapshot: bad, profile: profile(), newId: counter() });
      assert.equal(doc.header.name, "Ravi Menon");
      const experience = doc.sections.find((s) => s.type === "experience");
      assert.ok(experience, "experience from profile");
      assert.equal(experience.items[0].heading, "Account Executive");
      assert.equal(experience.items[0].subheading, "Fabrikam");
      assert.equal(experience.items[0].start, "2019 - 2023");
      assert.equal(experience.items[0].end, "");
      assert.deepEqual(
        experience.items[0].bullets.map((b) => b.text),
        ["Closed 40 deals."],
      );
      const education = doc.sections.find((s) => s.type === "education");
      assert.ok(education);
      assert.equal(education.items[0].end, "2016");
    }
  });

  it("fills a header field the snapshot lacks from the profile", () => {
    const snap = snapshot() as { identity: Record<string, unknown> };
    snap.identity.phone = null;
    const doc = seedResumeDocument({ snapshot: snap, profile: profile(), newId: counter() });
    assert.equal(doc.header.name, "Zoë Carter");
    assert.equal(doc.header.phone, "+91 98765 43210");
  });

  it("returns a valid header-only document when both are empty", () => {
    for (const input of [
      { snapshot: {}, profile: null },
      { snapshot: undefined, profile: emptyProfile() },
    ]) {
      const doc = seedResumeDocument({ ...input, newId: counter() });
      assert.deepEqual(doc.sections, []);
      assert.equal(doc.header.name, "");
      assert.equal(resumeDocumentSchema.safeParse(doc).success, true);
    }
  });

  it("omits a section with no items", () => {
    const snap = snapshot();
    snap.projects = [];
    snap.certifications = [];
    const doc = seedResumeDocument({ snapshot: snap, profile: null, newId: counter() });
    const types = doc.sections.map((s) => s.type);
    assert.equal(types.includes("projects"), false);
    assert.equal(types.includes("certifications"), false);
    for (const section of doc.sections) assert.ok(section.items.length > 0);
  });

  it("invents nothing: every number and capitalised word comes from the input", () => {
    const snap = snapshot();
    const input = JSON.stringify(snap) + JSON.stringify(profile());
    const doc = seedResumeDocument({ snapshot: snap, profile: profile(), newId: counter() });
    const tokens = textOf(doc)
      .join(" ")
      .match(/\d+|\p{Lu}[\p{L}]*/gu);
    assert.ok(tokens && tokens.length > 0);
    for (const token of tokens) assert.ok(input.includes(token), `"${token}" is not in the input`);
  });

  it("gives every section, item and bullet a unique id from newId", () => {
    const doc = seedResumeDocument({ snapshot: snapshot(), profile: null, newId: counter() });
    const ids: string[] = [];
    for (const section of doc.sections) {
      ids.push(section.id);
      for (const item of section.items) {
        ids.push(item.id);
        for (const bullet of item.bullets) ids.push(bullet.id);
      }
    }
    assert.ok(ids.length > 10);
    assert.equal(new Set(ids).size, ids.length);
    for (const id of ids) assert.match(id, /^id\d+$/);
  });

  it("keeps a very long summary and a 50-item history valid without dropping text", () => {
    const snap = snapshot() as { professional_summary: unknown; experience: unknown[]; skills: unknown[] };
    const summary = "Led the finance function with care and rigour. ".repeat(60).trim();
    snap.professional_summary = cv(summary);
    snap.experience = Array.from({ length: 50 }, (_, n) => ({
      title: `Role ${n}`,
      company: "Acme",
      duration: "2020",
      description: "x".repeat(10),
      start_date: null,
      end_date: null,
      is_current: false,
      confidence: 0.9,
    }));
    snap.skills = Array.from({ length: 100 }, (_, n) => ({ skill: `Skill ${n}`, confidence: 0.9 }));
    const doc = seedResumeDocument({ snapshot: snap, profile: null, newId: counter() });
    assert.equal(resumeDocumentSchema.safeParse(doc).success, true);
    const summarySection = doc.sections.find((s) => s.type === "summary");
    assert.ok(summarySection);
    assert.equal(summarySection.items[0].bullets.map((b) => b.text).join(" "), summary);
    const skills = doc.sections.find((s) => s.type === "skills");
    assert.ok(skills);
    assert.equal(skills.items.flatMap((i) => i.tags).length, 100);
  });

  it("output passes resumeDocumentSchema", () => {
    for (const input of [
      { snapshot: snapshot(), profile: profile() },
      { snapshot: {}, profile: profile() },
      { snapshot: {}, profile: null },
    ]) {
      const doc = seedResumeDocument({ ...input, newId: counter() });
      assert.equal(resumeDocumentSchema.safeParse(doc).success, true);
    }
  });
});

describe("seeding from loosely shaped legacy profile rows", () => {
  it("does not throw on null fields and leaves no empty entries", () => {
    const profile = {
      ...emptyProfile(),
      work_experience: [
        { title: "Analyst", company: "Contoso", duration: "2019-2021", description: null },
        {},
        { title: null, company: null, duration: null, description: null },
      ],
      education: [{}, { degree: "B.Com", institution: null, year: null }],
    } as unknown as Profile;
    let doc: ResumeDocument | undefined;
    assert.doesNotThrow(() => {
      doc = seedResumeDocument({ snapshot: undefined, profile, newId: counter() });
    });
    assert.equal(resumeDocumentSchema.safeParse(doc).success, true);
    const experience = doc?.sections.find((s) => s.type === "experience");
    assert.deepEqual(experience?.items.map((i) => i.heading), ["Analyst"]);
    const education = doc?.sections.find((s) => s.type === "education");
    assert.deepEqual(education?.items.map((i) => i.heading), ["B.Com"]);
  });
});
