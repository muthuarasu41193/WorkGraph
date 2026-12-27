"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Search } from "lucide-react";
import { ReferenceGuides } from "@/components/vault/ReferenceGuides";
import VaultExperienceCard from "@/components/vault/VaultExperienceCard";
import { VaultEvidenceLabelsExplainer } from "@/components/vault/VaultEvidenceLabels";
import VaultGuideFilters, {
  countActiveFilters,
  NO_GUIDE_FILTERS,
  toBrowseFilters,
  toGuideFilters,
  type GuideFilters,
} from "@/components/vault/VaultGuideFilters";
import { VaultPager } from "@/components/vault/VaultPager";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { messages } from "@/lib/messages";
import type { VaultExperienceListItem, VaultListFilters } from "@/lib/vault";
import { browseSearchParams, type GuideFacets } from "@/lib/vault/browse";

/** Long enough that typing a word asks the server once. */
const SEARCH_DELAY_MS = 350;

type Props = {
  experiences: VaultExperienceListItem[];
  total: number;
  page: number;
  pageSize: number;
  /** The filters in the address, which the list was loaded with. */
  filters: VaultListFilters;
  facets: GuideFacets;
  loadError?: string | null;
  /** Shown between the guides heading and the search. */
  promo?: React.ReactNode;
};

function listHref(filters: VaultListFilters, page = 1): string {
  const query = browseSearchParams(filters, page).toString();
  return `/interview-vault${query ? `?${query}` : ""}`;
}

/** The guide list on the Interview Vault front page. The server filters and pages it. */
export default function VaultMarketplace({
  experiences,
  total,
  page,
  pageSize,
  filters: applied,
  facets,
  loadError = null,
  promo,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState(applied.q ?? "");
  const [filters, setFilters] = useState<GuideFilters>(() => toGuideFilters(applied));
  const [showFilters, setShowFilters] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const wanted = listHref(toBrowseFilters(query, filters));
  const loaded = listHref(applied);

  useEffect(() => {
    if (wanted === loaded) return;
    const timer = window.setTimeout(() => {
      startTransition(() => router.replace(wanted, { scroll: false }));
    }, SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [wanted, loaded, router]);

  const activeFilters = countActiveFilters(filters);

  function clearAll() {
    setQuery("");
    setFilters(NO_GUIDE_FILTERS);
    // The clear button is about to unmount.
    searchRef.current?.focus();
  }

  return (
    <>
      <section id="guides" aria-labelledby="vault-guides" className="scroll-mt-20 space-y-4 border-t border-hairline pt-6">
        <div>
          <h2 id="vault-guides" className="text-role-subheading text-ink">
            {messages.vaultFrontGuidesTitle}
          </h2>
          <p className="mt-1 max-w-[65ch] text-role-caption text-ink-muted">{messages.vaultFrontCaveat}</p>
          <VaultEvidenceLabelsExplainer />
        </div>

        {promo}

        {loadError ? (
          <p className="rounded-card border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive" role="alert">
            {loadError}
          </p>
        ) : facets.total === 0 ? (
          <div className="border-l-2 border-accent pl-4">
            <h3 className="text-role-card-title text-ink">{messages.vaultFrontNoneTitle}</h3>
            <p className="mt-1 max-w-[60ch] text-role-body-small text-ink-muted">{messages.vaultFrontNoneBody}</p>
            <Button asChild className="mt-3 min-h-11">
              <Link href="/interview-vault/sell">{messages.vaultFrontSell}</Link>
            </Button>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative min-w-0 flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input
                  ref={searchRef}
                  className="min-h-11 pl-9"
                  placeholder="Search company, role, skills…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="Search guides"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="lg"
                aria-expanded={showFilters}
                aria-controls={showFilters ? "vault-guide-filters" : undefined}
                onClick={() => setShowFilters((open) => !open)}
              >
                {messages.vaultFrontMoreFilters(activeFilters)}
              </Button>
            </div>

            {showFilters ? (
              <VaultGuideFilters
                id="vault-guide-filters"
                filters={filters}
                onChange={(patch) => setFilters((current) => ({ ...current, ...patch }))}
                roundOptions={facets.interviewRounds}
                roundCountOptions={facets.roundCounts}
              />
            ) : null}

            <p className="text-role-caption text-ink-muted" role="status">
              {pending ? "Searching…" : `${total} ${total === 1 ? "guide" : "guides"}`}
            </p>

            {experiences.length > 0 ? (
              <>
                <ul aria-busy={pending} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {experiences.map((exp) => (
                    <li key={exp.id}>
                      <VaultExperienceCard experience={exp} />
                    </li>
                  ))}
                </ul>
                <VaultPager
                  page={page}
                  pageCount={Math.ceil(total / pageSize)}
                  hrefFor={(to) => `${listHref(applied, to)}#guides`}
                />
              </>
            ) : (
              <div>
                <p className="text-role-body-small text-ink-muted">{messages.vaultFrontNoMatch}</p>
                <Button type="button" variant="link" className="px-0" onClick={clearAll}>
                  {messages.vaultFrontClear}
                </Button>
              </div>
            )}
          </>
        )}
      </section>

      <ReferenceGuides />
    </>
  );
}
