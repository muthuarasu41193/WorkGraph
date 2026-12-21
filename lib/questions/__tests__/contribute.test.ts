import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { contributionsEnabled } from "../flags.ts";
import { interviewPrefill, interviewsToReport } from "../prefill.ts";
import { redact, riskWords } from "../redact.ts";
import { tidyDebrief } from "../tidy.ts";

describe("contact details", () => {
  it("removes emails, links and phone numbers", () => {
    for (const secret of [
      "ravi.k@corp.co.in",
      "ravi [at] corp [dot] com",
      "https://linkedin.com/in/ravi",
      "www.example.com/x",
      "+91 98765-43210",
      "(080) 4123 45678",
      "9876543210",
    ]) {
      const result = redact(`Ask ${secret} about it`);
      assert.equal(result.removed, true, secret);
      assert.ok(!result.text.includes(secret), secret);
    }
  });

  it("does not swallow the sentence after an address", () => {
    assert.equal(redact("Mail me@acme.test. Thanks").text, "Mail [email removed]. Thanks");
  });

  it("keeps ordinary numbers", () => {
    const text = "Sort 1000000 rows in 2 seconds, between 2019 and 2026, with O(n log n).";
    assert.deepEqual(redact(text), { text, removed: false });
  });

  it("flags confidential and online test wording", () => {
    assert.deepEqual(riskWords("I signed an NDA. The HackerRank test had this."), ["confidential", "online_test"]);
    assert.deepEqual(riskWords("Explain database indexes."), []);
  });
});

describe("AI tidy-up", () => {
  const lines = [{ round: "coding" as const, topic: "SQL", text: "Write a query for the second highest salary" }];

  it("falls back to the redacted text and says so when the AI fails or answers nonsense", async () => {
    for (const reply of [async () => "not json", async () => Promise.reject(new Error("down"))]) {
      const result = await tidyDebrief(lines, "11111111-1111-4111-8111-111111111111", reply);
      assert.deepEqual(result.flags, ["ai_unavailable"]);
      assert.equal(result.tidied[0].text, lines[0].text);
      assert.ok(result.tidied[0].title.length >= 8);
    }
  });
});

describe("tracker prefill", () => {
  const today = new Date("2026-12-19T10:00:00Z");
  const rows = [
    { id: "a", company: "Acme", role: "Engineer", status: "interview" as const, next_step_date: "2026-11-30" },
    { id: "b", company: "Beta", role: "Analyst", status: "interview" as const, next_step_date: "2026-12-30" },
    { id: "c", company: "Ceta", role: "Tester", status: "applied" as const, next_step_date: "2026-11-01" },
  ];

  it("asks only about interviews whose date has arrived", () => {
    assert.deepEqual(interviewsToReport(rows, today).map((row) => row.id), ["a"]);
  });

  it("fills company, role and month from the chosen row", () => {
    assert.deepEqual(interviewPrefill(rows, "a", today), { company: "Acme", role: "Engineer", month: "2026-11" });
    assert.deepEqual(interviewPrefill(rows, "b", today), { company: "Beta", role: "Analyst", month: "2026-12" });
    assert.deepEqual(interviewPrefill(rows, "zzz", today), { company: "", role: "", month: "2026-12" });
  });
});

describe("the public form flag", () => {
  it("is off unless set to true", () => {
    assert.equal(contributionsEnabled({}), false);
    assert.equal(contributionsEnabled({ QUESTION_CONTRIBUTIONS_ENABLED: "1" }), false);
    assert.equal(contributionsEnabled({ QUESTION_CONTRIBUTIONS_ENABLED: "true" }), true);
  });
});

describe("redaction of short links and other digits", () => {
  it("removes a short link and a number written in non-ASCII digits", () => {
    const out = redact("Form at forms.gle/abc123, call \u096f\u096e\u096d\u096c\u096b\u096a\u0969\u0968\u0967\u0966 today");
    assert.equal(out.text, "Form at [link removed], call [number removed] today");
  });

  it("leaves a technology name with a slash alone", () => {
    assert.equal(redact("Compare node.js/express with others").removed, false);
  });
});
