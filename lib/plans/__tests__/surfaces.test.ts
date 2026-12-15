import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { describe, it } from "node:test";

const read = (path: string) => readFileSync(path, "utf8");

describe("the pricing page reads plans from the data, not from feature components", () => {
  it("marketing components do not import the price or limit constants", () => {
    for (const file of readdirSync("components/marketing").filter((name) => name.endsWith(".tsx"))) {
      const source = read(`components/marketing/${file}`);
      assert.doesNotMatch(source, /PASS_PLANS/, file);
      assert.doesNotMatch(source, /LIMITS\.(free|premium|pro)/, file);
      assert.doesNotMatch(source, /from "@\/lib\/subscription"/, file);
    }
  });

  it("the pricing tiers server component gets the plans from the catalog and passes them down", () => {
    const source = read("components/marketing/PricingTiers.tsx");
    assert.match(source, /getPricingView\(\)/);
    assert.match(source, /pricing=\{pricing\}/);
  });

  it("no plan name, dollar price or day count is written into SeekerPricing", () => {
    const source = read("components/marketing/SeekerPricing.tsx");
    assert.doesNotMatch(source, /\$\d/);
    assert.doesNotMatch(source, /\b(30|90)-day/);
    assert.doesNotMatch(source, /pass_(30|90)/);
  });
});

describe("registering a feature key is described honestly", () => {
  it("the features screen says code still has to call canUse", () => {
    const source = read("components/admin/FeatureEditor.tsx");
    assert.match(source, /only adds a row to the catalog/);
    assert.match(source, /canUse/);
  });

  it("plan and feature screens show the apply-the-SQL notice and refuse edits while tables are missing", () => {
    for (const file of ["app/admin/plans/page.tsx", "app/admin/features/page.tsx"]) {
      const source = read(file);
      assert.match(source, /SetupNotice/, file);
      assert.match(source, /can\(role, "write"\)/, file);
    }
  });
});

describe("the add-a-feature guide exists", () => {
  it("covers registering, limits, canUse and recording usage", () => {
    const doc = read("docs/superpowers/plans/add-a-feature.md");
    for (const word of ["canUse", "PAID_FEATURES", "feature_usage", "/admin/features", "recordUsage"]) {
      assert.ok(doc.includes(word), word);
    }
  });
});
