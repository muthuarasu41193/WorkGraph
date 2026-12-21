/**
 * The terms every Interview Vault seller accepts before publishing. The exact
 * text is stored with each acceptance and emailed to the seller, so change
 * SELLER_TERMS_VERSION whenever any wording here changes.
 * Written without a lawyer. Have one review it.
 */

export const SELLER_TERMS_VERSION = "1.0";
export const SELLER_TERMS_EFFECTIVE = "21 December 2026";
export const SUPPORT_EMAIL = "contact@getworkgraph.com";

export type TermsSection = { id: string; title: string; points: readonly string[] };

export const SELLER_TERMS: readonly TermsSection[] = [
  {
    id: "agreement",
    title: "The agreement",
    points: [
      "These Seller Terms are a contract between you and WorkGraph (getworkgraph.com). You accept them electronically each time you publish a guide, and they add to the Terms of Service and the Acceptable Use Policy.",
      "You must be at least 18 and able to enter a contract under Indian law. Paid selling is for sellers in India.",
      "WorkGraph is an online intermediary that hosts guides written by sellers. You write your guide and you are responsible for it. WorkGraph does not write, verify or endorse it.",
    ],
  },
  {
    id: "your-promises",
    title: "Your promises",
    points: [
      "The guide is your own firsthand experience of an interview you attended, written in your own words, and truthful as far as you know.",
      "You did not agree to keep any of it confidential. It breaks no non-disclosure agreement, employment contract, exam rule or other duty you owe.",
      "It contains no online test or take-home content, screenshots, internal documents, question banks, answer rubrics, or other employer materials you are not allowed to share.",
      "It copies nothing from other websites, books, courses or people, and infringes no copyright, trade mark or other right.",
      "It names no interviewer or other person and includes no personal data about them. It contains no defamatory, abusive or unlawful statement.",
      "It includes no phone numbers, payment handles or links that move buyers off WorkGraph.",
      "You are not a current interviewer selling your own employer's interview process.",
    ],
  },
  {
    id: "licence",
    title: "What WorkGraph may do with your guide",
    points: [
      "You keep ownership. You give WorkGraph a non-exclusive, royalty-free, worldwide licence to host, format, display, preview, promote and sell access to the guide.",
      "Buyers who paid keep their access even if you later archive the guide or close your account, unless we must remove it.",
      "The text of a paid guide is not used in the free question bank.",
    ],
  },
  {
    id: "money",
    title: "Price, fee, payouts and tax",
    points: [
      "You set the price before GST, within the limits the site shows.",
      "WorkGraph keeps a platform fee. Payouts are not open yet. The fee and payout rules will be shown to you and must be accepted before your first payout. No income is promised.",
      "Before any payout you must give your legal name, PAN and bank or UPI details. WorkGraph may deduct tax the law requires. You are responsible for your own income tax and any GST you owe.",
    ],
  },
  {
    id: "refunds",
    title: "Refunds",
    points: [
      "A buyer may ask for a refund within 14 days if the guide cannot be opened or is materially different from its description.",
      "An approved refund is taken out of your earnings for that sale.",
    ],
  },
  {
    id: "removal",
    title: "Takedowns and breaches",
    points: [
      "Anyone may report a guide. WorkGraph may hide or remove it at any time while it checks, without notice where the law or the risk requires.",
      "If you break these terms we may remove content, hold earnings connected to it, refund buyers, and suspend or close your account.",
      "We may share your details and this record with a court or authority when the law requires, or to establish or defend a legal claim.",
    ],
  },
  {
    id: "responsibility",
    title: "Indemnity and limit of liability",
    points: [
      "You will compensate WorkGraph and its people for claims, losses, penalties and reasonable legal costs that arise from your guide, your breach of these terms, or your violation of law or another person's rights.",
      "To the extent the law allows, WorkGraph is not liable for indirect or lost-profit losses, and its total liability to you is limited to the greater of Rs 1,000 and the fees it kept from your sales in the previous three months.",
      "Nothing here removes a right that the law does not allow you to give up.",
    ],
  },
  {
    id: "records",
    title: "Records, changes and disputes",
    points: [
      "We keep a copy of the terms you accepted with the date, your account, email, IP address and browser, and email you a copy. We keep this record after you close your account, for legal claims and tax.",
      "If these terms change, you must accept the new version before you next publish.",
      `Write to ${SUPPORT_EMAIL} with any complaint. We acknowledge it within 24 hours and aim to resolve it within 7 days.`,
      "Indian law governs these terms, and the courts in India have jurisdiction.",
    ],
  },
];

export function sellerTermsText(): string {
  const body = SELLER_TERMS.map(
    (section, index) => `${index + 1}. ${section.title}\n${section.points.map((point) => `- ${point}`).join("\n")}`,
  ).join("\n\n");
  return `WorkGraph Seller Terms, version ${SELLER_TERMS_VERSION} (${SELLER_TERMS_EFFECTIVE})\n\n${body}`;
}
