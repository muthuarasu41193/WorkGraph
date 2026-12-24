"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { ReferenceGuides } from "@/components/vault/ReferenceGuides";
import VaultExperienceCard from "@/components/vault/VaultExperienceCard";
import { VaultEvidenceLabelsExplainer } from "@/components/vault/VaultEvidenceLabels";
import VaultGuideFilters, { countActiveFilters, NO_GUIDE_FILTERS, type GuideFilters } from "@/components/vault/VaultGuideFilters";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { messages } from "@/lib/messages";
import type { VaultExperienceListItem } from "@/lib/vault";
import { filterAndSortVaultBrowse } from "@/lib/vault/filters";

type Props = {
  initialExperiences: VaultExperienceListItem[];
  loadError?: string | null;
  /** Shown between the guides heading and the search. */
  promo?: React.ReactNode;
};

/** The guide list on the Interview Vault front page. */
export default function VaultMarketplace({ initialExperiences, loadError = null, promo }: Props) {
  const [experiences] = useState(initialExperiences);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<GuideFilters>(NO_GUIDE_FILTERS);
  const [showFilters, setShowFilters] = useState(false);

  const filtered = useMemo(() => {
    const { company, role, interviewRound, difficulty, rounds, result, dateFrom, dateTo, sort } = filters;
    const browse = experiences.map((exp) => ({
      id: exp.id,
      company: exp.company,
      role: exp.role,
      level: exp.level,
      interview_round: exp.interview_round,
      skills: exp.skills,
      difficulty: exp.difficulty,
      rounds: exp.rounds,
      result: exp.result,
      interview_date: exp.interview_date,
      published_at: exp.published_at,
      updated_at: exp.updated_at,
      content_confirmed_at: exp.content_confirmed_at,
      avg_rating: exp.avg_rating,
      sales_count: exp.sales_count,
    }));
    const ids = new Set(
      filterAndSortVaultBrowse(browse, {
        q: query,
        company,
        role,
        interview_round: interviewRound,
        difficulty:
          difficulty !== "all" ? (difficulty as NonNullable<VaultExperienceListItem["difficulty"]>) : undefined,
        rounds: rounds !== "all" ? Number(rounds) : undefined,
        result: result !== "all" ? (result as NonNullable<VaultExperienceListItem["result"]>) : undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        sort,
      }).map((item) => item.id),
    );
    const byId = new Map(experiences.map((exp) => [exp.id, exp]));
    return [...ids].map((id) => byId.get(id)).filter((exp): exp is VaultExperienceListItem => Boolean(exp));
  }, [experiences, query, filters]);

  const roundOptions = useMemo(() => {
    const set = new Set<string>();
    for (const exp of experiences) {
      if (exp.interview_round?.trim()) set.add(exp.interview_round.trim());
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [experiences]);

  const roundCountOptions = useMemo(() => {
    const set = new Set<number>();
    for (const exp of experiences) {
      if (exp.rounds != null) set.add(exp.rounds);
    }
    return [...set].sort((a, b) => a - b);
  }, [experiences]);

  const activeFilters = countActiveFilters(filters);
  const searchRef = useRef<HTMLInputElement>(null);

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
        ) : experiences.length === 0 ? (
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
                roundOptions={roundOptions}
                roundCountOptions={roundCountOptions}
              />
            ) : null}

            {filtered.length > 0 ? (
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((exp) => (
                  <li key={exp.id}>
                    <VaultExperienceCard experience={exp} />
                  </li>
                ))}
              </ul>
            ) : (
              <div role="status">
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
