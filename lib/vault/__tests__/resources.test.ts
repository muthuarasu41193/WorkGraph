import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { MAX_RESOURCES, handleSaveResources, parseResourceLinks, type ResourceStore } from "../resources";

const GUIDE = "0b7a2c1e-5d2e-4a43-9a53-0d1f2c3b4a59";
const LINK = { title: "Mock interview video", url: "https://youtu.be/abc123" };

function fakeStore(sellerId: string | null = "seller") {
  const saved: unknown[] = [];
  const store: ResourceStore = {
    async sellerOf() {
      return sellerId;
    },
    async save(experienceId, userId, links) {
      saved.push({ experienceId, userId, links });
    },
  };
  return { store, saved };
}

describe("parseResourceLinks", () => {
  it("keeps titled https links, trimmed", () => {
    assert.deepEqual(parseResourceLinks([{ title: "  Notes  ", url: " https://example.com/n " }]), [
      { title: "Notes", url: "https://example.com/n" },
    ]);
    assert.deepEqual(parseResourceLinks([]), []);
  });

  it("refuses anything that could run script, hide a login or is not a web link", () => {
    for (const url of ["javascript:alert(1)", "data:text/html,x", "http://example.com", "https://user:pw@example.com", "notes"]) {
      assert.equal(parseResourceLinks([{ title: "x", url }]), null, url);
    }
  });

  it("refuses missing titles, extra fields and too many links", () => {
    assert.equal(parseResourceLinks([{ title: " ", url: LINK.url }]), null);
    assert.equal(parseResourceLinks([{ ...LINK, html: "<b>" }]), null);
    assert.equal(parseResourceLinks(Array.from({ length: MAX_RESOURCES + 1 }, () => LINK)), null);
    assert.equal(parseResourceLinks("nope"), null);
  });
});

describe("handleSaveResources", () => {
  const body = { links: [LINK] };

  it("saves for the guide's seller", async () => {
    const { store, saved } = fakeStore();
    const result = await handleSaveResources({ userId: "seller", store, experienceId: GUIDE, body });
    assert.equal(result.status, 200);
    assert.deepEqual(saved, [{ experienceId: GUIDE, userId: "seller", links: [LINK] }]);
  });

  it("refuses visitors, other users and bad input without writing", async () => {
    const { store, saved } = fakeStore();
    const call = (userId: string | null, input: unknown, experienceId = GUIDE) =>
      handleSaveResources({ userId, store, experienceId, body: input });
    assert.equal((await call(null, body)).status, 401);
    assert.equal((await call("buyer", body)).status, 404);
    assert.equal((await call("seller", { links: [{ title: "x", url: "javascript:1" }] })).status, 400);
    assert.equal((await call("seller", body, "nope")).status, 400);
    assert.deepEqual(saved, []);
  });
});
