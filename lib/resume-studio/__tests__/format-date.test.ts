import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { formatDateRange, formatResumeDate } from "../format-date.ts";

describe("formatResumeDate", () => {
  it("writes a year and month as a short month and year", () => {
    assert.equal(formatResumeDate("2021-01"), "Jan 2021");
    assert.equal(formatResumeDate("2020-12"), "Dec 2020");
    assert.equal(formatResumeDate("2018-03-15"), "Mar 2018");
  });

  it("keeps a bare year and anything it cannot read, trimmed", () => {
    assert.equal(formatResumeDate("2021"), "2021");
    assert.equal(formatResumeDate("  Jan 2021 "), "Jan 2021");
    assert.equal(formatResumeDate("Spring 2019"), "Spring 2019");
    assert.equal(formatResumeDate("2019 - 2023"), "2019 - 2023");
    assert.equal(formatResumeDate("2021-13"), "2021-13");
    assert.equal(formatResumeDate(""), "");
  });
});

describe("formatDateRange", () => {
  it("shows a current role as start to Present", () => {
    assert.equal(formatDateRange("2021-01", "", true), "Jan 2021 – Present");
  });

  it("shows a finished role as start to end", () => {
    assert.equal(formatDateRange("2018-03", "2020-12", false), "Mar 2018 – Dec 2020");
  });

  it("shows whichever side exists when only one does", () => {
    assert.equal(formatDateRange("2019 - 2023", "", false), "2019 - 2023");
    assert.equal(formatDateRange("", "2017", false), "2017");
    assert.equal(formatDateRange("", "", true), "Present");
    assert.equal(formatDateRange("", "", false), "");
  });

  it("prefers Present over a stale end date for a current role", () => {
    assert.equal(formatDateRange("2021-01", "2022-02", true), "Jan 2021 – Present");
  });
});
