/** Removes contact details and spots risky wording. Pure; runs before any AI sees the text. */

const EMAIL = /[\p{L}\p{N}._%+-]+\s*(?:@|\[at\]|\(at\))\s*[\p{L}\p{N}-]+(?:(?:\.|\s*(?:\[dot\]|\(dot\))\s*)\p{L}{2,})+/giu;
/** Full addresses, and short ones such as bit.ly/x or forms.gle/x. */
const LINK = /\b(?:https?:\/\/|www\.)\S+|\b(?:[a-z0-9-]+\.)+(?:com|in|io|me|ly|co|gg|gle|app|net|org|dev|link)\/(?:[^\s,;]*[^\s,;.)])?/gi;
/** Digits with the usual spaces, dots, brackets or hyphens between them; 10 to 15 digits is a phone number. */
const PHONE = /\+?\(?\p{Nd}[\p{Nd}\s().\/–-]{8,}\p{Nd}/gu;

const RISK_WORDS: readonly [string, RegExp][] = [
  ["confidential", /\b(confidential|nda|non[- ]disclosure|internal (?:doc|document|wiki|tool)|do not share|proprietary)\b/i],
  ["online_test", /\b(hackerrank|hackerearth|codility|mettl|amcat|online (?:assessment|test)|take[- ]home|screenshot)\b/i],
];

export function redact(text: string): { text: string; removed: boolean } {
  let removed = false;
  const mark = (replacement: string) => () => {
    removed = true;
    return replacement;
  };
  const out = text
    .replace(EMAIL, mark("[email removed]"))
    .replace(LINK, mark("[link removed]"))
    .replace(PHONE, (match) => {
      const digits = [...match.replace(/\P{Nd}/gu, "")].length;
      if (digits < 10 || digits > 15) return match;
      removed = true;
      return "[number removed]";
    });
  return { text: out, removed };
}

export function riskWords(text: string): string[] {
  return RISK_WORDS.filter(([, pattern]) => pattern.test(text)).map(([flag]) => flag);
}
