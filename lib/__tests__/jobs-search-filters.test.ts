import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  activeChips,
  EMPTY_FILTERS,
  filtersFromPreferences,
  hasFilters,
  parseFilters,
  toQuery,
  toRpcPayload,
} from "../jobs-search/filters";

const parse = (query: string) => parseFilters(new URLSearchParams(query));

describe("parseFilters", () => {
  it("is empty for an empty URL", () => {
    assert.deepEqual(parse(""), EMPTY_FILTERS);
    assert.equal(hasFilters(EMPTY_FILTERS), false);
  });

  it("round-trips every filter through the URL", () => {
    const query =
      "q=product+manager&place=Pune&country=IN%2CDE&mode=remote%2Chybrid&type=full_time&level=senior" +
      "&company=stripe%2Cbeta+labs&posted=7&pay=stated&currency=INR&min=1500000&direct=1&visa=1&open=1&sort=salary&page=3";
    const filters = parse(query);
    assert.deepEqual(parse(toQuery(filters)), filters);
    assert.deepEqual(filters.countries, ["IN", "DE"]);
    assert.deepEqual(filters.companies, ["stripe", "beta labs"]);
    assert.equal(filters.salaryMin, 1500000);
    assert.equal(filters.page, 3);
  });

  it("drops values it does not know", () => {
    const filters = parse("mode=space&type=forever&level=wizard&posted=4&min=-5&country=zzz&currency=BTC&sort=random&page=0");
    assert.deepEqual(filters, EMPTY_FILTERS);
  });

  it("ignores a minimum pay with no currency", () => {
    assert.equal(parse("min=100000").salaryMin, null);
  });

  it("reads links saved before this change", () => {
    const filters = parse("locMode=remote&date=7&loc=Berlin&company=Stripe&type=Full-time%2CContract&hideClosed=1&src=lever");
    assert.deepEqual(filters.modes, ["remote"]);
    assert.equal(filters.posted, 7);
    assert.deepEqual(filters.places, ["Berlin"]);
    assert.deepEqual(filters.companies, ["stripe"]);
    assert.deepEqual(filters.types, ["full_time", "contract"]);
    assert.equal(filters.hideOld, true);
    assert.deepEqual(filters.sources, ["lever"]);
  });
});

describe("toRpcPayload", () => {
  it("names each filter the way search_jobs reads it", () => {
    const payload = toRpcPayload(parse("q=a&place=Pune&pay=stated&currency=USD&min=90000&open=1&page=2"), {
      pageSize: 25,
      skills: ["react"],
      excludeUrls: ["https://x"],
    });
    assert.deepEqual(payload, {
      q: "a",
      places: ["Pune"],
      pay_stated: true,
      currency: "USD",
      salary_min: 90000,
      hide_old: true,
      sort: "newest",
      limit: 25,
      offset: 25,
      exclude_urls: ["https://x"],
    });
  });

  it("sends skills only for best match", () => {
    const payload = toRpcPayload(parse("sort=match"), { pageSize: 25, skills: ["react"] });
    assert.equal(payload.sort, "skills");
    assert.deepEqual(payload.skills, ["react"]);
  });
});

describe("activeChips", () => {
  it("gives one removable chip per choice and resets the page", () => {
    const filters = parse("mode=remote%2Chybrid&company=beta+labs&posted=1&page=4");
    const chips = activeChips(filters, { "beta labs": "Beta Labs" });
    assert.deepEqual(chips.map((c) => c.label), ["Remote", "Hybrid", "Beta Labs", "Past 24 hours"]);
    assert.deepEqual(chips[0].without.modes, ["hybrid"]);
    assert.equal(chips[0].without.page, 1);
    assert.deepEqual(chips[3].without.posted, null);
  });
});

describe("filtersFromPreferences", () => {
  it("turns saved roles, places and work mode into visible filters", () => {
    const filters = filtersFromPreferences({
      targetRoles: ["Product Manager"],
      preferredLocations: ["India"],
      locationMode: "remote",
    });
    assert.deepEqual(filters.titles, ["Product Manager"]);
    assert.deepEqual(filters.countries, ["IN"]);
    assert.deepEqual(filters.modes, ["remote"]);
  });

  it("matches named cities as places", () => {
    const filters = filtersFromPreferences({ preferredLocations: ["Pune", "Mumbai"] });
    assert.deepEqual(filters.places, ["Pune", "Mumbai"]);
    assert.deepEqual(filters.countries, []);
  });
});

describe("review regressions", () => {
  it("keeps a comma phrase as one place through the URL", () => {
    const filters = parse("place=San+Francisco%2C+CA&place=Pune");
    assert.deepEqual(filters.places, ["San Francisco, CA", "Pune"]);
    assert.deepEqual(parse(toQuery(filters)).places, filters.places);
  });

  it("turns a company name with punctuation into its stored key", () => {
    assert.deepEqual(parse("company=Observe.AI").companies, ["observe ai"]);
  });
});
