/**
 * Job card copy. Source descriptions are untrusted listing text.
 * A generated summary is used only when a caller already has one.
 * There is no model call here — render time must not hit a paid API.
 */

const SUMMARY_MAX = 160;

const FIELD_LABEL =
  "tags|types|type|categories|category|departments|department|locations|location|seniority|experience";

function normalize(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", bull: "•", middot: "·",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", euro: "€", pound: "£", auml: "ä", ouml: "ö", uuml: "ü",
  Auml: "Ä", Ouml: "Ö", Uuml: "Ü", szlig: "ß", eacute: "é",
};
/** Feeds encode markup once, and the text inside it once more. */
const DECODE_PASSES = 2;
/** A feed's "Tags: …" line is short; anything longer is the posting itself. */
const TAG_LINE_MAX = 300;
const BREAK = "\u0001";

function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, name: string) => {
    if (name[0] !== "#") return ENTITIES[name] ?? match;
    const code = name[1] === "x" || name[1] === "X" ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
  });
}

/** Feed markup as plain text, with a mark wherever a tag stood. The result is only ever shown as text. */
function stripMarkup(raw: string): string {
  let text = raw;
  for (let pass = 0; pass < DECODE_PASSES; pass += 1) {
    text = decodeEntities(text)
      .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, BREAK)
      .replace(/<\/?[a-z][^<>]*>/gi, BREAK)
      .replace(/<\/?[a-z][^<>]*$/i, BREAK);
  }
  return text;
}

const STARTS_WITH_FIELD = new RegExp(String.raw`^(?:${FIELD_LABEL})\s*:`, "i");
const NEXT_FIELD = new RegExp(String.raw`\s(?:${FIELD_LABEL})\s*:`, "i");

/** Drop leading "Tags: …" style fields, but only where the next field or "About …" shows where they end. */
function dropFieldLabels(value: string): string {
  let text = value;
  while (STARTS_WITH_FIELD.test(text)) {
    const ends = [text.search(NEXT_FIELD), text.search(/\sAbout\s/)].filter((at) => at > 0);
    if (!ends.length) break;
    text = text.slice(Math.min(...ends)).trim();
  }
  return text;
}

const ANY_TAG = /<\/?[a-z][^<>]*>/i;
const BLOCK_TAG = /<\/?(?:p|div|br|h[1-6]|ul|ol|li|tr|table|section|article|header|footer|blockquote)\b[^<>]*>/gi;
const INLINE_TAG = /<\/?(?:a|b|i|u|em|strong|span|font|sup|sub|small|mark|code)\b[^<>]*>/gi;

/** Markup as separate lines, with list items starting "•". The result is only ever shown as text. */
export function textLines(raw: string): string[] {
  let text = raw;
  // In HTML a single line break is only layout; a blank line is a real break.
  if (ANY_TAG.test(decodeEntities(text))) {
    text = text.split(/\n[ \t\r]*\n/).map(normalize).join("\n");
  }
  for (let pass = 0; pass < DECODE_PASSES; pass += 1) {
    text = decodeEntities(text)
      .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
      .replace(/<li\b[^<>]*>/gi, "\n• ")
      .replace(BLOCK_TAG, "\n")
      .replace(INLINE_TAG, "")
      .replace(/<\/?[a-z][^<>]*>/gi, " ")
      .replace(/<\/?[a-z][^<>]*$/i, " ");
  }
  const lines: string[] = [];
  let bullet = false;
  for (const line of text.split("\n").map(normalize)) {
    if (line === "•") bullet = true; // the item's text is in a paragraph of its own
    else if (line) {
      lines.push(bullet && !line.startsWith("•") ? `• ${line}` : line);
      bullet = false;
    }
  }
  return lines;
}

/** The same listing without the feed's leading "Tags: …" lines. */
export function descriptionLines(raw: string): string[] {
  const lines = textLines(raw);
  while (lines.length > 1 && lines[0].length <= TAG_LINE_MAX && STARTS_WITH_FIELD.test(lines[0])) lines.shift();
  return lines;
}

/** Plain text of a listing, without feed markup, field-label noise or a leading "About {Company}". */
export function sanitizeJobDescription(raw: string, company?: string | null): string {
  let marked = stripMarkup(raw).trim();
  const firstTag = marked.indexOf(BREAK);
  if (firstTag > 0 && firstTag <= TAG_LINE_MAX && STARTS_WITH_FIELD.test(marked)) marked = marked.slice(firstTag);
  let text = dropFieldLabels(normalize(marked.replaceAll(BREAK, " ")));
  if (!text) return "";

  const companyName = company?.trim();
  if (companyName) {
    text = normalize(text.replace(new RegExp(`^about\\s+${escapeRegExp(companyName)}\\b\\s*`, "i"), ""));
  }

  text = normalize(text.replace(/^about\s+([A-Za-z0-9][\w.&'-]*)\s+\1\b\s*/i, "$1 "));
  return text;
}

export function truncateJobSummary(value: string, max = SUMMARY_MAX): string {
  const text = normalize(value);
  if (text.length <= max) return text;
  const slice = text.slice(0, max - 1);
  const cut = slice.lastIndexOf(" ");
  const base = (cut > 80 ? slice.slice(0, cut) : slice).trimEnd();
  return `${base}…`;
}

export type JobSummary = {
  text: string;
  /** "ai" only when the text came from a generated summary field. */
  kind: "ai" | "excerpt";
};

/**
 * Hook for a generated summary: pass `generatedSummary` when a stored or
 * previously computed summary exists. Otherwise this returns the sanitized
 * description, truncated to 160 characters, and kind "excerpt".
 */
export function buildJobSummary(input: {
  description?: string | null;
  company?: string | null;
  generatedSummary?: string | null;
}): JobSummary | null {
  const generated = input.generatedSummary?.replace(/\s+/g, " ").trim();
  if (generated) {
    return { text: truncateJobSummary(generated), kind: "ai" };
  }
  const excerpt = sanitizeJobDescription(input.description ?? "", input.company);
  if (!excerpt) return null;
  return { text: truncateJobSummary(excerpt), kind: "excerpt" };
}

export function jobSummaryLabel(kind: JobSummary["kind"]): "AI summary" | "Summary" {
  return kind === "ai" ? "AI summary" : "Summary";
}
