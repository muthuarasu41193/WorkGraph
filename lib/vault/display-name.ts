/**
 * The name a seller shows on their public page. It is free text that anyone can
 * read, so only letters and name punctuation pass, and nothing that can be used
 * to reach the seller outside WorkGraph. The database repeats these checks
 * (supabase/migrations/20261231200000_vault_seller_pages.sql).
 */
export const DISPLAY_NAME_MIN = 2;
export const DISPLAY_NAME_MAX = 40;

const CHARACTERS = /^[\p{L}\p{M} .'’-]*$/u;
/** Characters that show as nothing, and so can split a word or address apart unseen. */
const HIDDEN = /\p{Default_Ignorable_Code_Point}/u;
const STACKED_MARKS = /\p{M}{4,}/u;
const LATIN = /\p{Script=Latin}/u;
const LATIN_LOOKALIKES = /[\p{Script=Cyrillic}\p{Script=Greek}]/u;
/** "mysite.in" and "t.me". Initials such as "A.K." stay. */
const DOMAIN = /\.(?=\p{L}[\p{L}\p{M}])|\s\.|\.\s*(com|in|me|io|co|ly|net|org|app|dev|link|gg)(?![\p{L}\p{M}])/iu;
const SPELT_ADDRESS = /(?<![\p{L}\p{M}])(dot\s*(com|in|me|io|co|net|org)|at\s+\p{L}+\s+com)(?![\p{L}\p{M}])/iu;
const CONTACT_WORD =
  /(?<![\p{L}\p{M}])(whats\s*app|wa\s*me|signal|g\s*pay|upi|insta|call|dm|e-?mail|phone|mobile|contact|message|www|https?|admin|official|support|moderator)(?![\p{L}\p{M}])/iu;
/** Looked for with spaces and punctuation removed, so "t e l e g r a m" is caught. */
const CONTACT_SITE =
  /whatsapp|telegram|instagram|linkedin|facebook|snapchat|discord|youtube|twitter|gmail|hotmail|outlook|yahoo|paytm|phonepe|workgraph/i;
/** Four or more number words or numerals in a row spell out a phone number. */
const SPELT_NUMBER = /(zero|one|two|three|four|five|six|seven|eight|nine){4}|[〇零一二三四五六七八九十]{4}/i;

const BAD_CHARACTERS = "Use a name only: letters, spaces, dots, apostrophes and hyphens.";
const BAD_CONTENT = "No links, handles or contact details. Write only the name buyers should see.";

/** What gets checked and stored: ordinary-width letters, single spaces. */
export function cleanDisplayName(value: string): string {
  return value.normalize("NFKC").replace(/ {2,}/g, " ").trim();
}

export function displayNameProblem(value: string): string | null {
  const name = cleanDisplayName(value);
  const length = [...name].length;
  if (length > DISPLAY_NAME_MAX) return `Keep the name to ${DISPLAY_NAME_MAX} characters.`;
  if (!CHARACTERS.test(name) || HIDDEN.test(value) || STACKED_MARKS.test(name)) return BAD_CHARACTERS;
  if (LATIN.test(name) && LATIN_LOOKALIKES.test(name)) return "Write the name in one alphabet.";
  if ((name.match(/\p{L}/gu)?.length ?? 0) < DISPLAY_NAME_MIN) {
    return `Enter at least ${DISPLAY_NAME_MIN} letters.`;
  }
  const compact = name.replace(/[ .'’-]/g, "");
  // "dot-com" reads the same as "dot com".
  const spaced = name.replace(/-/g, " ");
  const unsafe =
    DOMAIN.test(spaced) ||
    SPELT_ADDRESS.test(spaced) ||
    CONTACT_WORD.test(spaced) ||
    CONTACT_SITE.test(compact) ||
    SPELT_NUMBER.test(compact);
  return unsafe ? BAD_CONTENT : null;
}
