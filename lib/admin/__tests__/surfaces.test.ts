import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { readRepoFile } from "./helpers/db.ts";

const PAGE_MIN_ROLE: Record<string, string> = {
  "app/admin/page.tsx": "support",
  "app/admin/users/page.tsx": "support",
  "app/admin/users/[id]/page.tsx": "support",
  "app/admin/simulator/page.tsx": "support",
  "app/admin/audit/page.tsx": "admin",
  "app/admin/staff/page.tsx": "founder",
  "app/admin/plans/page.tsx": "support",
  "app/admin/features/page.tsx": "support",
  "app/admin/payments/page.tsx": "support",
  "app/admin/subscriptions/page.tsx": "support",
};

const ROUTES = [
  "app/api/admin/users/[id]/actions/route.ts",
  "app/api/admin/users/export/route.ts",
  "app/api/admin/staff/route.ts",
  "app/api/admin/plans/route.ts",
  "app/api/admin/features/route.ts",
];

describe("admin pages check the role on the server", () => {
  for (const [file, role] of Object.entries(PAGE_MIN_ROLE)) {
    it(`${file} requires ${role}`, () => {
      assert.match(readRepoFile(file), new RegExp(`requireStaffPage\\("${role}"\\)`));
    });
  }
  it("the shared layout also requires staff and hides links by capability, not by trusting the browser", () => {
    const source = readRepoFile("app/admin/layout.tsx");
    assert.match(source, /requireStaffPage\("support"\)/);
    assert.match(source, /can\(role, "manage_staff"\)/);
  });
});

describe("admin write routes", () => {
  for (const file of ROUTES) {
    const source = readRepoFile(file);
    it(`${file} is POST only, same-origin checked, and guarded before reading the body`, () => {
      assert.match(source, /export async function POST/);
      assert.doesNotMatch(source, /export async function (GET|PUT|PATCH|DELETE)/);
      assert.match(source, /isSameOrigin\(request\)/);
      const guard = source.indexOf('requireStaffApi("support")');
      assert.ok(guard > 0);
      const body = Math.min(...["request.json", "request.formData"].map((s) => source.indexOf(s)).filter((i) => i >= 0));
      assert.ok(guard < body);
      assert.match(source, /return staff\.response/);
    });
  }
  it("the user action route takes the target from the URL and never from the body", () => {
    const source = readRepoFile("app/api/admin/users/[id]/actions/route.ts");
    assert.match(source, /context\.params/);
  });
});

describe("signed-out admin pages get a real 404", () => {
  it("middleware uses the edge helper only after reading the session, and keeps page checks in place", () => {
    const source = readRepoFile("middleware.ts");
    assert.match(source, /hideAdminFromSignedOut\(request\.nextUrl\.pathname, Boolean\(data\?\.user\)\)/);
    assert.ok(source.indexOf("auth.getUser()") < source.indexOf("hideAdminFromSignedOut("));
  });
});

describe("secrets and content", () => {
  it("admin code never reads resume text or documents", () => {
    for (const file of ["lib/admin/read-user-detail.ts", "lib/admin/read-users.ts", "lib/admin/read-lists.ts"]) {
      const source = readRepoFile(file).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      assert.doesNotMatch(source, /resume_raw_text|resume_documents|resume_versions|cover_letters|prompt/i, file);
    }
  });
});
