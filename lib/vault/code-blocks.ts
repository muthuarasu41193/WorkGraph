export type TextBlock = { code: boolean; value: string };

/** Splits plain text on ``` fences. A fence left open runs to the end. */
export function splitCodeBlocks(text: string): TextBlock[] {
  return text
    .replace(/\r\n/g, "\n")
    .split(/^[ \t]*```.*$\n?/m)
    .map((value, index) => ({ code: index % 2 === 1, value: value.replace(/^\n+|\s+$/g, "") }))
    .filter((block) => block.value);
}
