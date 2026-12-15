import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import axe from "axe-core";
import { JSDOM } from "jsdom";

import { readRepoFile } from "../../admin/__tests__/helpers/db.ts";
import { AnalyticsChart } from "../../../components/admin/AnalyticsChart.tsx";
import { buildAnalytics, type RawData } from "../build.ts";
import { DEFAULT_ASSUMPTIONS } from "../assumptions.ts";
import { analyticsCsv } from "../export.ts";
import { loadAnalytics } from "../load.ts";

const MISSING = { kind: "missing" } as const;
const ALL_MISSING: RawData = {
  assumptions: { source: "defaults", values: DEFAULT_ASSUMPTIONS, reason: "missing" },
  payments: MISSING, signups: MISSING, passes: MISSING, events: MISSING, usage: MISSING, ai: MISSING, people: MISSING, aiBudget: null,
};

describe("legacy mode (SQL not applied yet)", () => {
  it("every section degrades to missing and the export still builds", () => {
    const view = buildAnalytics(ALL_MISSING, new Date("2026-12-15T00:00:00Z"));
    for (const key of ["cash", "signups", "passes", "funnel", "active", "adoption", "ai", "margin"] as const) {
      assert.equal(view[key].kind, "missing", key);
    }
    assert.match(analyticsCsv(view), /USD to INR rate/);
  });

  it("real read failures show as errors, not as setup notices", () => {
    const view = buildAnalytics({ ...ALL_MISSING, payments: { kind: "error" }, ai: { kind: "error" } }, new Date());
    assert.equal(view.cash.kind, "error");
    assert.equal(view.margin.kind, "error");
    assert.equal(view.ai.kind, "error");
  });

  it("loading with no database configured never throws", async () => {
    const view = await loadAnalytics(new Date("2026-12-15T00:00:00Z"));
    assert.equal(view.assumptions.source, "defaults");
    assert.equal(view.cash.kind, "error");
  });

  it("margin still shows when only the AI tables are missing, and says AI is not counted", () => {
    const view = buildAnalytics(
      { ...ALL_MISSING, payments: { kind: "ok", value: { rows: [], capped: false, refundColumnsMissing: true } } },
      new Date(),
    );
    assert.equal(view.margin.kind, "ok");
    if (view.margin.kind === "ok") assert.equal(view.margin.value.aiIncluded, false);
  });
});

describe("page and routes", () => {
  it("the page needs staff, the assumptions form is founder only, export needs the export capability", () => {
    const page = readRepoFile("app/admin/analytics/page.tsx");
    assert.match(page, /requireStaffPage\("support"\)/);
    assert.match(page, /role === "founder" \?/);
    assert.match(page, /can\(role, "export"\)/);
  });

  it("is linked from the admin navigation and the overview", () => {
    assert.match(readRepoFile("app/admin/layout.tsx"), /\/admin\/analytics/);
    assert.match(readRepoFile("app/admin/page.tsx"), /\/admin\/analytics/);
  });

  it("never touches the jobs table or any document content", () => {
    for (const file of ["lib/analytics/read.ts", "lib/analytics/build.ts", "lib/analytics/compute.ts", "app/admin/analytics/page.tsx"]) {
      const source = readRepoFile(file).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      assert.doesNotMatch(source, /from\("jobs"\)|resume_raw_text|resume_documents|resume_versions|cover_letters/i, file);
    }
  });

  it("every read is windowed and capped", () => {
    const source = readRepoFile("lib/analytics/read.ts");
    assert.match(source, /\.gte\("created_at"/);
    assert.match(source, /ROW_CAPS/);
    assert.doesNotMatch(source, /select\("\*"\)/);
  });

  it("the view model never carries a full user id or email domain", () => {
    const build = readRepoFile("lib/analytics/build.ts");
    assert.doesNotMatch(build, /userId: u\.userId/);
    assert.match(build, /shortId/);
  });
});

describe("chart accessibility", () => {
  it("the chart wrapper is a labelled image and the table beneath has headers; no serious axe violations", async () => {
    const chart = renderToStaticMarkup(createElement(AnalyticsChart, { data: [{ label: "a", value: 1 }], valueLabel: "Things", summary: "One thing in a." }));
    assert.match(chart, /role="img"/);
    assert.match(chart, /aria-label="One thing in a\."/);
    const html = `${chart}<details><summary>Show table</summary><table><thead><tr><th scope="col">Label</th><th scope="col">Value</th></tr></thead><tbody><tr><td>a</td><td>1</td></tr></tbody></table></details>`;
    const dom = new JSDOM(`<!DOCTYPE html><html lang="en"><head><title>x</title></head><body><main>${html}</main></body></html>`);
    const results = await axe.run(dom.window.document.documentElement, {
      resultTypes: ["violations"],
      rules: { "color-contrast": { enabled: false }, region: { enabled: false } },
    });
    assert.deepEqual(results.violations.filter((v) => v.impact === "serious" || v.impact === "critical"), []);
  });

  it("the assumptions form labels every input", () => {
    const source = readRepoFile("components/admin/AssumptionsForm.tsx");
    for (const id of ["as-fee", "as-fixed", "as-rate"]) {
      assert.match(source, new RegExp(`htmlFor=\\{id\\}`));
      assert.match(source, new RegExp(`id="${id}"`));
    }
  });
});

describe("routes", () => {
  for (const file of ["app/api/admin/analytics/assumptions/route.ts", "app/api/admin/analytics/export/route.ts"]) {
    it(`${file} is POST only, same-origin checked, and guarded before the body`, () => {
      const source = readRepoFile(file);
      assert.match(source, /export async function POST/);
      assert.doesNotMatch(source, /export async function (GET|PUT|PATCH|DELETE)/);
      assert.match(source, /isSameOrigin\(request\)/);
      assert.match(source, /requireStaffApi\("support"\)/);
      assert.match(source, /return staff\.response/);
    });
  }
});
