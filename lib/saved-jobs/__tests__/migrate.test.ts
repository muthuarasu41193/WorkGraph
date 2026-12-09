import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { legacySavedJobsKey, migrateLegacySavedJobs, migratedMarkerKey } from "@/lib/saved-jobs/client";

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

function recorder(ok = true) {
  const calls: string[][] = [];
  return {
    calls,
    post: async (jobIds: string[]) => {
      calls.push(jobIds);
      return { ok };
    },
  };
}

const user = "u1";

describe("migrateLegacySavedJobs", () => {
  it("posts the old list once, sets the marker and clears the old key", async () => {
    const storage = fakeStorage({ [legacySavedJobsKey(user)]: JSON.stringify(["a", "b"]) });
    const server = recorder();
    const result = await migrateLegacySavedJobs({ userId: user, storage, post: server.post });
    assert.equal(result, "migrated");
    assert.deepEqual(server.calls, [["a", "b"]]);
    assert.equal(storage.getItem(migratedMarkerKey(user)), "1");
    assert.equal(storage.getItem(legacySavedJobsKey(user)), null);
  });

  it("does nothing the second time", async () => {
    const storage = fakeStorage({ [legacySavedJobsKey(user)]: JSON.stringify(["a"]) });
    const server = recorder();
    await migrateLegacySavedJobs({ userId: user, storage, post: server.post });
    const again = await migrateLegacySavedJobs({ userId: user, storage, post: server.post });
    assert.equal(again, "already");
    assert.equal(server.calls.length, 1);
  });

  it("sets the marker without posting when there is no old list", async () => {
    const storage = fakeStorage();
    const server = recorder();
    assert.equal(await migrateLegacySavedJobs({ userId: user, storage, post: server.post }), "nothing");
    assert.equal(server.calls.length, 0);
    assert.equal(storage.getItem(migratedMarkerKey(user)), "1");
  });

  it("keeps the old list and sets no marker when the server refuses it", async () => {
    const storage = fakeStorage({ [legacySavedJobsKey(user)]: JSON.stringify(["a"]) });
    const result = await migrateLegacySavedJobs({ userId: user, storage, post: recorder(false).post });
    assert.equal(result, "failed");
    assert.equal(storage.getItem(migratedMarkerKey(user)), null);
    assert.notEqual(storage.getItem(legacySavedJobsKey(user)), null);
  });

  it("keeps the old list when the request throws", async () => {
    const storage = fakeStorage({ [legacySavedJobsKey(user)]: JSON.stringify(["a"]) });
    const result = await migrateLegacySavedJobs({
      userId: user,
      storage,
      post: async () => {
        throw new Error("offline");
      },
    });
    assert.equal(result, "failed");
    assert.equal(storage.getItem(migratedMarkerKey(user)), null);
  });

  it("treats a corrupt list as empty without throwing", async () => {
    const storage = fakeStorage({ [legacySavedJobsKey(user)]: "{not json" });
    const server = recorder();
    assert.equal(await migrateLegacySavedJobs({ userId: user, storage, post: server.post }), "nothing");
    assert.equal(server.calls.length, 0);
  });

  it("keeps each user's list apart", async () => {
    const storage = fakeStorage({ [legacySavedJobsKey("u2")]: JSON.stringify(["x"]) });
    const server = recorder();
    assert.equal(await migrateLegacySavedJobs({ userId: user, storage, post: server.post }), "nothing");
    assert.notEqual(storage.getItem(legacySavedJobsKey("u2")), null);
  });
});
