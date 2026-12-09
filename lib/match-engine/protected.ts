/**
 * Requirements about protected characteristics are never turned into items, so they are never
 * rated against a resume and never lower a score (spec 5.9, engineering rule 13).
 * Narrow on purpose: whole words only, so "manage", "message", "single sign-on" and
 * "race conditions" stay. The prompt asks the model to leave these out; this is the code check.
 */
const PROTECTED_REQUIREMENT_RE = new RegExp(
  [
    String.raw`\b(?:male|female|gender|sex|sexual orientation|transgender)\b`,
    String.raw`\b(?:men|women)\s+(?:only|candidates?|applicants?)\b`,
    String.raw`\bage\b\s*(?:\d|limit|range|group|between|below|above|under|over|:)`,
    String.raw`\baged\s*\d`,
    String.raw`\byears of age\b`,
    String.raw`\b\d{2}\s*(?:-|–|to)\s*\d{2}\s*(?:years|yrs)\b`,
    String.raw`\b(?:date of birth|dob)\b`,
    String.raw`\b(?:married|unmarried|marital)\b`,
    String.raw`\b(?:citizen\w*|nationality|national origin)\b`,
    String.raw`\b(?:religio\w*|caste|hindu|muslim|christian|sikh|jain|buddhist|jewish)\b`,
    String.raw`\b(?:racial|ethnic\w*)\b`,
    String.raw`\b(?:pregnan\w*|disabilit\w*|health condition|medical condition)\b`,
  ].join("|"),
  "i",
);

export function isProtectedRequirement(text: string): boolean {
  return PROTECTED_REQUIREMENT_RE.test(text);
}
