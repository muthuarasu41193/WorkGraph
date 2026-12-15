import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { readRepoFile } from "./helpers/db.ts";

const PAGES = ["metrics", "inventory", "vault-refunds", "vault-reports"].map((n) => `app/admin/${n}/page.tsx`);
const ROUTES = ["refunds", "reports", "reviews"].map((n) => `app/api/admin/vault/${n}/[id]/route.ts`);

describe("admin surfaces use the central staff check", () => {
  for (const file of PAGES) {
    it(`${file} requires a staff role and no longer reads ADMIN_EMAILS itself`, () => {
      const source = readRepoFile(file);
      assert.match(source, /requireStaffPage\("admin"\)/);
      assert.doesNotMatch(source, /metrics\/admin|isAdminEmail/);
    });
  }
  for (const file of ROUTES) {
    it(`${file} requires a staff role before reading the body`, () => {
      const source = readRepoFile(file);
      const guard = source.indexOf('requireStaffApi("admin")');
      assert.ok(guard > 0);
      assert.ok(guard < source.indexOf("request.json"));
      assert.match(source, /return staff\.response/);
      assert.doesNotMatch(source, /metrics\/admin|isAdminEmail/);
    });
  }
});
