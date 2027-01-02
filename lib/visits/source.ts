/**
 * Turns where a visit came from into the short name the counter stores. Pure. Only a site's host name or a
 * plain campaign tag is kept, never a full address, a search term or anything about the person.
 */
const KNOWN: ReadonlyArray<readonly [string, RegExp]> = [
  ["LinkedIn", /(^|\.)linkedin(\.|$)|^lnkd\.in$|^li$/],
  ["WhatsApp", /(^|\.)whatsapp(\.|$)|^wa\.me$|^wa$/],
  ["Instagram", /(^|\.)instagram(\.|$)|^ig$/],
  ["Facebook", /(^|\.)facebook(\.|$)|^fb(\.me)?$/],
  ["X", /^(t\.co|x\.com|x|com\.twitter\.android)$|(^|\.)twitter(\.com)?$/],
  ["Telegram", /(^|\.)telegram(\.|$)|^t\.me$/],
  ["YouTube", /(^|\.)youtube(\.|$)|^youtu\.be$/],
  ["Reddit", /(^|\.)reddit(\.|$)/],
  ["Gmail", /^mail\.google\.com$|^com\.google\.android\.gm$|^gmail$/],
  ["Google", /(^|\.)google(\.[a-z]{2,3}){1,2}$|^com\.google\.|^google$/],
  ["Bing", /(^|\.)bing(\.com)?$/],
  ["DuckDuckGo", /(^|\.)duckduckgo(\.com)?$/],
];
/** Sign-in and payment pages send people back to us: that is not where they came from. */
const RETURNS = /^accounts\.google\.|(^|\.)supabase\.co$|(^|\.)razorpay\.com$/;
const TAG = /^[a-z0-9_.-]{1,40}$/;
/** A tag that is a number or an id could point at one person, so it is not kept. */
const IDENTIFIER = /^[\d_.-]+$|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}|\d{7,}/;
const HOST = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

const text = (value: unknown): string => (typeof value === "string" ? value.trim().toLowerCase() : "");
const known = (value: string): string | undefined => KNOWN.find(([, pattern]) => pattern.test(value))?.[0];

export function referrerHost(referrer: string): string {
  try {
    return new URL(referrer).hostname;
  } catch {
    return "";
  }
}

/** null means this arrival should not be counted under any source. */
export function visitSource(referrer: unknown, tag: unknown): string | null {
  const host = text(referrer);
  const label = text(tag);
  if (TAG.test(label) && !IDENTIFIER.test(label)) return known(label) ?? label;
  if (RETURNS.test(host)) return null;
  if (!host || host.length > 60) return "Direct";
  return known(host) ?? (HOST.test(host) ? host.replace(/^www\./, "") : "Direct");
}
