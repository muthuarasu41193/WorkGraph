import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  APPLICATION_COLUMNS,
  APPLICATION_STATUSES,
  isApplicationStatus,
  mapApplicationRow,
} from "@/lib/applications";
import { followUpState, needsFollowUp } from "@/lib/applications-followup";
import { applicationInsertSchema, applicationUpdateSchema } from "@/lib/validation/application";

describe("saved application stage", () => {
  it("is the first stage and a valid status", () => {
    assert.equal(APPLICATION_STATUSES[0], "saved");
    assert.equal(isApplicationStatus("saved"), true);
    assert.equal(APPLICATION_COLUMNS[0].id, "saved");
  });

  it("accepts a saved insert with a job id and a linked resume", () => {
    const parsed = applicationInsertSchema.parse({
      company: "Acme",
      role: "Engineer",
      status: "saved",
      job_id: "abc-123",
      resume_document_id: "11111111-1111-4111-8111-111111111111",
    });
    assert.equal(parsed.status, "saved");
    assert.equal(parsed.job_id, "abc-123");
  });

  it("rejects a resume link that is not a uuid and an over-long job id", () => {
    const base = { company: "Acme", role: "Engineer" };
    assert.equal(applicationInsertSchema.safeParse({ ...base, resume_document_id: "nope" }).success, false);
    assert.equal(applicationInsertSchema.safeParse({ ...base, job_id: "x".repeat(201) }).success, false);
  });

  it("lets an update link a resume copy", () => {
    const parsed = applicationUpdateSchema.parse({
      resume_document_id: "11111111-1111-4111-8111-111111111111",
    });
    assert.equal(parsed.resume_document_id, "11111111-1111-4111-8111-111111111111");
  });

  it("never nudges a saved job, however old its date is", () => {
    const state = followUpState(
      { status: "saved", applied_date: "2026-01-01", next_step_date: null, timeline: [] },
      "2026-12-09",
    );
    assert.equal(state, "none");
    assert.equal(needsFollowUp(state), false);
  });

  it("maps job_id and resume_document_id, null when absent", () => {
    const base = { id: "a", user_id: "u", company: "Acme", role: "Eng", status: "saved", applied_date: "2026-12-09" };
    const bare = mapApplicationRow(base);
    assert.equal(bare.job_id, null);
    assert.equal(bare.resume_document_id, null);
    const linked = mapApplicationRow({ ...base, job_id: "j1", resume_document_id: "d1" });
    assert.equal(linked.job_id, "j1");
    assert.equal(linked.resume_document_id, "d1");
    assert.equal(linked.status, "saved");
  });
});
