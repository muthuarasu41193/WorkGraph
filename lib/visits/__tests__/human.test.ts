import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createHumanGate } from "../human.ts";

function page(webdriver = false) {
  const target = new EventTarget();
  const sent: string[] = [];
  const gate = createHumanGate<string>({ target, webdriver, send: (v) => sent.push(v), isTrusted: () => true });
  return { target, sent, gate };
}

describe("createHumanGate", () => {
  it("holds page views until a person does something, then sends them in order", () => {
    const { target, sent, gate } = page();
    gate.count("/");
    gate.count("/jobs");
    assert.deepEqual(sent, []);
    target.dispatchEvent(new Event("pointermove"));
    assert.deepEqual(sent, ["/", "/jobs"]);
    gate.count("/pricing");
    target.dispatchEvent(new Event("keydown"));
    assert.deepEqual(sent, ["/", "/jobs", "/pricing"]);
  });

  it("is not fooled by scripted scrolling", () => {
    const { target, sent, gate } = page();
    gate.count("/");
    target.dispatchEvent(new Event("scroll"));
    assert.deepEqual(sent, []);
  });

  it("ignores events made by a script", () => {
    const target = new EventTarget();
    const sent: string[] = [];
    createHumanGate<string>({ target, webdriver: false, send: (v) => sent.push(v) }).count("/");
    target.dispatchEvent(new Event("pointerdown"));
    assert.deepEqual(sent, []);
  });

  it("counts nothing for an automated browser", () => {
    const { target, sent, gate } = page(true);
    gate.count("/");
    target.dispatchEvent(new Event("pointerdown"));
    assert.deepEqual(sent, []);
  });
});
