/**
 * Search-engine helpers for the public question pages. They use only what a signed-out visitor
 * already sees: titles, tags and labels. Never the text of a question, a checklist, a report or a person.
 */
import { siteUrl } from "@/lib/site-url";
import { isOpenBank } from "@/lib/questions/open-source/sources";
import { LABEL_NAMES, ROUND_NAMES, type QuestionCompany, type QuestionSummary } from "@/lib/questions/taxonomy";

export const SITEMAP_QUESTION_CAP = 2000;

/** A search-result description: what the page is and how it is labelled. */
export function questionDescription(question: QuestionSummary, companyName: string): string {
  const label = question.label === "reported" ? "Reported by a candidate" : "Practice question written by WorkGraph";
  return `${label}: ${ROUND_NAMES[question.round]} round, ${question.role} at ${companyName}. Open it free with an account. Not affiliated with ${companyName}.`.slice(0, 300);
}

export function questionPageTitle(question: QuestionSummary): string {
  return `${question.title.slice(0, 90)} | ${LABEL_NAMES[question.label]} interview question | WorkGraph`;
}

/** Filtered lists are copies of the main list; they stay out of search results. */
export function isFilteredView(search: Record<string, string | string[] | undefined>): boolean {
  return Object.values(search).some((value) => (Array.isArray(value) ? value.length > 0 : Boolean(value)));
}

type Crumb = { name: string; path: string };

/** schema.org BreadcrumbList, as an object. */
export function breadcrumbJsonLd(crumbs: Crumb[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: siteUrl(crumb.path),
    })),
  };
}

/** Safe to place inside a script tag: "<" can never close it. */
export function jsonLdString(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, "");
}

export type SitemapEntry = { path: string; priority: number };

/** Question list, company pages and question pages. Nothing else from the bank. */
export function questionSitemapEntries(bank: { companies: QuestionCompany[]; questions: QuestionSummary[] }): SitemapEntry[] {
  if (bank.questions.length === 0) return [];
  return [
    { path: "/interview-vault/questions", priority: 0.7 },
    ...bank.companies.map((company) => ({ path: `/interview-vault/companies/${company.slug}`, priority: 0.7 })),
    // Company questions first, so imports are what the cap cuts.
    ...[...bank.questions].sort((a, b) => Number(isOpenBank(a)) - Number(isOpenBank(b))).slice(0, SITEMAP_QUESTION_CAP).map((question) => ({ path: `/interview-vault/questions/${question.id}`, priority: 0.5 })),
  ];
}
