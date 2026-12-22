/**
 * Turns source markdown into plain text. The text is untrusted data: it is never run,
 * never treated as instructions, and never rendered as HTML.
 */
const FENCE = /^\s*(```|~~~)/;

export type TextBlock = { code: boolean; text: string };

/** Splits on ``` fences. An unclosed fence runs to the end. */
export function splitBlocks(text: string): TextBlock[] {
  const blocks: TextBlock[] = [];
  let lines: string[] = [];
  let code = false;
  let indent = 0;
  const flush = () => {
    const joined = lines.join("\n").replace(/^\n+|\s+$/g, "");
    if (joined) blocks.push({ code, text: joined });
    lines = [];
  };
  for (const line of text.split("\n")) {
    if (FENCE.test(line)) {
      flush();
      code = !code;
      indent = line.length - line.trimStart().length;
      continue;
    }
    lines.push(code ? line.replace(new RegExp(`^ {0,${indent}}`), "") : line);
  }
  flush();
  return blocks;
}

const ENTITIES: Record<string, string> = { "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " ", "&amp;": "&" };

function prose(text: string): string {
  // Inline code is set aside so that `<div>` in backticks survives the tag removal.
  const kept: string[] = [];
  let out = text.replace(/`([^`\n]+)`/g, (_, code: string) => `\u0000${kept.push(code) - 1}\u0000`);
  const references = new Set<string>();
  out = out
    .replace(/<!--[\s\S]*?-->/g, "")
    // [name]: https://... definitions, and the links that point at them.
    .replace(/^ {0,3}\[([^\]\n]+)\]:[ \t]*\S+.*$/gm, (_, name: string) => (references.add(name.toLowerCase()), ""))
    // Credit the source itself gave keeps its address.
    .replace(/<a\s[^>]*href=["']?(https?:\/\/[^"'\s>]+)[^>]*>\s*(Source[^<]*)<\/a>/gi, "$2 ($1)")
    .replace(/(Sources?(?:\(s\))?:[ \t]*)\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, "$1$2 ($3)")
    .replace(/\[(Sources?:[^\]]*)\]\((https?:\/\/[^)\s]+)\)/g, "$1 ($2)")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[((?:[^\[\]]|\[[^\]]*\])*)\]\((?:[^()]|\([^()]*\))*\)/g, "$1")
    .replace(/\[([^\]\n]+)\]\[([^\]\n]*)\]/g, (all: string, label: string, name: string) =>
      references.has((name || label).toLowerCase()) ? label : all,
    )
    .replace(/\[([^\]\n]+)\]/g, (all: string, label: string) => (references.has(label.toLowerCase()) ? label : all))
    .replace(/<\/?[a-zA-Z][^<>]*>/g, "")
    .replace(/&(lt|gt|quot|#39|nbsp|amp);/g, (entity) => ENTITIES[entity] ?? entity)
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, "$2")
    .replace(/^(\s*)\*\s+/gm, "$1- ")
    .replace(/(^|[\s(])\*(?=\S)([^*\n]*\S)\*(?=$|[\s).,:;!?])/gm, "$1$2")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n");
  return out.replace(/\u0000(\d+)\u0000/g, (_, index: string) => kept[Number(index)] ?? "");
}

/** Removes the indentation every non-empty line shares. */
export function dedent(text: string): string {
  const widths = text
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => line.length - line.trimStart().length);
  const width = widths.length ? Math.min(...widths) : 0;
  return width ? text.split("\n").map((line) => line.slice(width)).join("\n") : text;
}

export function cleanMarkdown(markdown: string): string {
  const safe = markdown
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "")
    // Exercism wraps notes in ~~~~ fences. They are prose, not code.
    .replace(/^[ \t]*~~~~.*$/gm, "")
    // ```x``` on one line is inline code, not the start of a block.
    .replace(/```([^`\n]+)```/g, "`$1`");
  return splitBlocks(safe)
    .map((block) => (block.code ? `\`\`\`\n${block.text}\n\`\`\`` : prose(dedent(block.text)).trim()))
    .filter(Boolean)
    .join("\n\n");
}

/** A one-line title: no markdown, at most `max` characters. */
export function cleanTitle(markdown: string, max = 200): string {
  const title = cleanMarkdown(markdown).replace(/`/g, "").replace(/\s+/g, " ").trim();
  if (title.length <= max) return title;
  const cut = title.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 40)).trimEnd()}…`;
}

/** Shortens at a paragraph break and never leaves a code fence open. */
export function clipBody(body: string, max = 7600): string {
  if (body.length <= max) return body;
  const cut = body.slice(0, max);
  const at = cut.lastIndexOf("\n\n");
  let out = cut.slice(0, at > max / 2 ? at : max).trimEnd();
  if ((out.match(/^```/gm)?.length ?? 0) % 2 === 1) out += "\n```";
  return `${out}\n\n(Shortened. The full text is at the source link.)`;
}

/** The heading anchor GitHub makes. */
export function githubSlug(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/<[^<>]*>/g, "")
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .trim()
    .replace(/\s/g, "-");
}
