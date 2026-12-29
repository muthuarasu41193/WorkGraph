/**
 * Turns a page address into the short label the visit counter stores. Pure. No query string, id, code or
 * unknown text is ever kept, so the table holds page types only and stays small.
 */
const SECTIONS = new Set([
  "account", "applications", "billing", "create-profile", "design-system", "home", "interview-vault", "jobs",
  "legal", "login", "notes", "onboarding", "prep-pack", "pricing", "profile", "r", "reset-password", "signup",
  "sources", "tracker", "trust", "unsubscribe", "upload", "waitlist",
]);
/** Second and third segments that name a page, not a record. A test keeps these lists in step with app/. */
const SUBPAGES = new Set([
  "account/subscription", "design-system/states", "prep-pack/countdown",
  "legal/acceptable-use", "legal/cookies", "legal/dpa", "legal/privacy", "legal/seller-terms", "legal/terms",
  "interview-vault/ambassador", "interview-vault/dashboard", "interview-vault/debrief", "interview-vault/mock",
  "interview-vault/preparation", "interview-vault/questions", "interview-vault/reference",
  "interview-vault/saved", "interview-vault/sell", "interview-vault/takedown",
  "interview-vault/questions/credits", "interview-vault/questions/for-job",
]);
const UNCOUNTED = new Set(["admin", "api", "_next", "auth", "dev"]);

export function visitPath(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.length > 500) return null;
  const [first, second, third] = raw.split(/[?#]/)[0].split("/").filter(Boolean);
  if (!first) return "/";
  if (UNCOUNTED.has(first)) return null;
  if (!SECTIONS.has(first)) return "/other";
  if (!second) return `/${first}`;
  if (!SUBPAGES.has(`${first}/${second}`)) return `/${first}/:id`;
  if (!third) return `/${first}/${second}`;
  return SUBPAGES.has(`${first}/${second}/${third}`) ? `/${first}/${second}/${third}` : `/${first}/${second}/:id`;
}

const BOT = /bot|crawl|spider|slurp|preview|monitor|headless|lighthouse|curl|wget|python|node-fetch|axios/i;

export const isBot = (userAgent: string | null): boolean => !userAgent || BOT.test(userAgent);
