import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import axe from "axe-core";
import { JSDOM } from "jsdom";

import { PlanBadge, RoleBadge, SetupNotice, Stat } from "../../../components/admin/AdminBits.tsx";
import { UserFilters } from "../../../components/admin/UserFilters.tsx";
import { parseUserListQuery } from "../schemas.ts";

async function violations(html: string) {
  const dom = new JSDOM(`<!DOCTYPE html><html lang="en"><head><title>Admin</title></head><body><main>${html}</main></body></html>`);
  const results = await axe.run(dom.window.document.documentElement, {
    resultTypes: ["violations"],
    rules: { "color-contrast": { enabled: false }, region: { enabled: false } },
  });
  return results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
}

test("the users filter form and export button have labels and no serious axe violations", async () => {
  const html = renderToStaticMarkup(createElement(UserFilters, { query: parseUserListQuery({ q: "ann" }), canExport: true }));
  assert.match(html, /for="f-q"/);
  assert.deepEqual(await violations(html), []);
});

test("support does not get an export button", () => {
  const html = renderToStaticMarkup(createElement(UserFilters, { query: parseUserListQuery({}), canExport: false }));
  assert.doesNotMatch(html, /Download CSV/);
});

test("badges, stats and the setup notice have no serious axe violations", async () => {
  const html = renderToStaticMarkup(
    createElement("div", null,
      createElement(SetupNotice, { what: "Notes" }),
      createElement(Stat, { label: "Users", value: "12" }),
      createElement(PlanBadge, { state: "complimentary" }),
      createElement(RoleBadge, { role: "admin" }),
    ),
  );
  assert.match(html, /Apply the SQL bundle first/);
  assert.deepEqual(await violations(html), []);
});
