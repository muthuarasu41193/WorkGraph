import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { browseLabel, impactLine, recentGuides, timeAgo } from "../home-view";

const NOW = new Date("2026-12-11T12:00:00Z");

describe("timeAgo", () => {
  it("reads like the design", () => {
    assert.equal(timeAgo("2026-12-11T09:00:00Z", NOW), "Today");
    assert.equal(timeAgo("2026-12-08T12:00:00Z", NOW), "3 days ago");
    assert.equal(timeAgo("2026-12-04T12:00:00Z", NOW), "1 week ago");
    assert.equal(timeAgo("2026-10-11T12:00:00Z", NOW), "2 months ago");
  });

  it("is empty for a missing or broken date", () => {
    assert.equal(timeAgo(null, NOW), "");
    assert.equal(timeAgo("soon", NOW), "");
  });
});

describe("browseLabel", () => {
  it("shows a real count only once there are enough to count", () => {
    assert.equal(browseLabel(0), "Browse experiences");
    assert.equal(browseLabel(9), "Browse experiences");
    assert.equal(browseLabel(2480), "Browse 2,480 experiences");
  });
});

describe("impactLine", () => {
  it("separates the number of guides from money from sales", () => {
    assert.deepEqual(impactLine(5, 3563), { contributions: "5 contributions", sales: "$37.51" });
    assert.deepEqual(impactLine(1, 0), { contributions: "1 contribution", sales: null });
  });
});

describe("recentGuides", () => {
  it("takes the three newest and keeps at most three topics each", () => {
    const guide = (id: string, published_at: string) => ({ id, published_at, skills: ["a", "b", "c", "d"] });
    const picked = recentGuides([
      guide("old", "2026-01-01"),
      guide("newest", "2026-12-10"),
      guide("mid", "2026-11-01"),
      guide("new", "2026-12-01"),
    ]);
    assert.deepEqual(picked.map((g) => g.id), ["newest", "new", "mid"]);
    assert.deepEqual(picked[0]?.skills, ["a", "b", "c"]);
  });
});
