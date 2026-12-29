import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { TEXT_ROLES } from "../../components/ui/text";
import { WG_COLORS } from "../design-tokens";
import { cn } from "../utils";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

function lightTokens(): Record<string, string> {
  const css = read("app/tokens.css");
  const at = css.indexOf('[data-theme="light"]');
  const body = css.slice(at, css.indexOf("}", at));
  return Object.fromEntries(
    [...body.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2].toLowerCase()]),
  );
}

describe("type roles", () => {
  const css = read("app/typography.css");

  it("styles every role that components can ask for", () => {
    for (const role of TEXT_ROLES) {
      assert.match(css, new RegExp(`\\.text-role-${role}[\\s,{]`), role);
    }
  });

  it("uses one typeface for headings and text", () => {
    assert.doesNotMatch(css, /font-display-face/);
    assert.doesNotMatch(read("app/layout.tsx"), /newsreader/i);
  });
});

describe("approved palette", () => {
  const tokens = lightTokens();

  it("uses a white canvas, neutral ink and emerald accent", () => {
    assert.equal(tokens.surface, "#ffffff");
    assert.equal(tokens.ink, "#16181d");
    assert.equal(tokens.accent, "#0f5c2e");
  });

  it("keeps the email and chart mirror in step with the tokens", () => {
    const mirrored: [string, string][] = [
      ["surface", WG_COLORS.surface],
      ["surface-raised", WG_COLORS.surfaceRaised],
      ["surface-sunken", WG_COLORS.surfaceSunken],
      ["ink", WG_COLORS.ink],
      ["ink-muted", WG_COLORS.inkMuted],
      ["ink-subtle", WG_COLORS.inkSubtle],
      ["hairline", WG_COLORS.hairline],
      ["accent-wash", WG_COLORS.accentWash],
    ];
    for (const [token, value] of mirrored) assert.equal(value.toLowerCase(), tokens[token], token);
  });
});

describe("class merging", () => {
  it("keeps a type role beside a text colour", () => {
    assert.equal(cn("text-role-button", "text-accent-ink"), "text-role-button text-accent-ink");
    assert.equal(cn("text-ink-muted", "text-role-caption"), "text-ink-muted text-role-caption");
  });

  it("lets a later type role replace an earlier one", () => {
    assert.equal(cn("text-role-body", "text-role-caption"), "text-role-caption");
  });
});
