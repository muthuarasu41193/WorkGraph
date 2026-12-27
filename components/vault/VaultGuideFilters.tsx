"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  VAULT_DIFFICULTIES,
  VAULT_DIFFICULTY_LABELS,
  VAULT_RESULTS,
  VAULT_RESULT_LABELS,
  type VaultListFilters,
} from "@/lib/vault";
import { EXPERIENCE_BANDS, parseBrowseParams } from "@/lib/vault/browse";
import type { VaultSort } from "@/lib/vault/filters";

export const NO_GUIDE_FILTERS = {
  company: "",
  role: "",
  interviewRound: "",
  difficulty: "all",
  rounds: "all",
  result: "all",
  dateFrom: "",
  dateTo: "",
  experience: "all",
  city: "",
  price: "all",
  sort: "relevance" as VaultSort,
};

export type GuideFilters = typeof NO_GUIDE_FILTERS;

export function toGuideFilters(applied: VaultListFilters): GuideFilters {
  return {
    company: applied.company ?? "",
    role: applied.role ?? "",
    interviewRound: applied.interview_round ?? "",
    difficulty: applied.difficulty ?? "all",
    rounds: applied.rounds != null ? String(applied.rounds) : "all",
    result: applied.result ?? "all",
    dateFrom: applied.date_from ?? "",
    dateTo: applied.date_to ?? "",
    experience: applied.experience ?? "all",
    city: applied.city ?? "",
    price: applied.price ?? "all",
    sort: applied.sort ?? "relevance",
  };
}

/** The form's values as list filters, held to the same rules as an address. */
export function toBrowseFilters(q: string, filters: GuideFilters): VaultListFilters {
  const chosen = (value: string) => (value === "all" ? "" : value);
  return parseBrowseParams({
    q,
    company: filters.company,
    role: filters.role,
    interview_round: filters.interviewRound,
    difficulty: chosen(filters.difficulty),
    rounds: chosen(filters.rounds),
    result: chosen(filters.result),
    date_from: filters.dateFrom,
    date_to: filters.dateTo,
    experience: chosen(filters.experience),
    city: filters.city,
    price: chosen(filters.price),
    sort: filters.sort,
  }).filters;
}

/** How many filters are narrowing the list. The sort order narrows nothing. */
export function countActiveFilters(filters: GuideFilters): number {
  return (Object.keys(NO_GUIDE_FILTERS) as Array<keyof GuideFilters>).filter(
    (key) => key !== "sort" && filters[key] !== NO_GUIDE_FILTERS[key],
  ).length;
}

type Props = {
  id: string;
  filters: GuideFilters;
  onChange: (patch: Partial<GuideFilters>) => void;
  roundOptions: string[];
  roundCountOptions: number[];
};

export default function VaultGuideFilters({ id, filters, onChange, roundOptions, roundCountOptions }: Props) {
  const { company, role, interviewRound, difficulty, rounds, result, dateFrom, dateTo, experience, city, price, sort } =
    filters;

  return (
    <div id={id} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 [&_input]:w-full [&_input]:min-w-0 [&_input]:min-h-11 [&_[data-slot=select-trigger]]:min-h-11 [&_[data-slot=select-trigger]]:w-full [&>*]:min-w-0">
      <div className="space-y-1.5">
        <Label htmlFor="filter-experience">Experience</Label>
        <Select value={experience} onValueChange={(value) => onChange({ experience: value })}>
          <SelectTrigger id="filter-experience">
            <SelectValue placeholder="Any" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any</SelectItem>
            {EXPERIENCE_BANDS.map((band) => (
              <SelectItem key={band.id} value={band.id}>
                {band.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="filter-city">Location</Label>
        <Input
          id="filter-city"
          value={city}
          maxLength={60}
          onChange={(e) => onChange({ city: e.target.value })}
          placeholder="City, or Remote"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="filter-price">Price</Label>
        <Select value={price} onValueChange={(value) => onChange({ price: value })}>
          <SelectTrigger id="filter-price">
            <SelectValue placeholder="Free or paid" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Free or paid</SelectItem>
            <SelectItem value="free">Free</SelectItem>
            <SelectItem value="paid">Paid</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="filter-company">Company</Label>
        <Input
          id="filter-company"
          value={company}
          onChange={(e) => onChange({ company: e.target.value })}
          placeholder="e.g. Acme"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="filter-role">Role</Label>
        <Input
          id="filter-role"
          value={role}
          onChange={(e) => onChange({ role: e.target.value })}
          placeholder="e.g. Frontend"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="filter-round">Interview round</Label>
        <Select
          value={interviewRound || "all"}
          onValueChange={(value) => onChange({ interviewRound: value === "all" ? "" : value })}
        >
          <SelectTrigger id="filter-round">
            <SelectValue placeholder="All rounds" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All rounds</SelectItem>
            {roundOptions.map((round) => (
              <SelectItem key={round} value={round}>
                {round}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="filter-difficulty">Difficulty</Label>
        <Select value={difficulty} onValueChange={(value) => onChange({ difficulty: value })}>
          <SelectTrigger id="filter-difficulty">
            <SelectValue placeholder="All" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            {VAULT_DIFFICULTIES.map((d) => (
              <SelectItem key={d} value={d}>
                {VAULT_DIFFICULTY_LABELS[d]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="filter-rounds">Round count</Label>
        <Select value={rounds} onValueChange={(value) => onChange({ rounds: value })}>
          <SelectTrigger id="filter-rounds">
            <SelectValue placeholder="All" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            {roundCountOptions.map((r) => (
              <SelectItem key={r} value={String(r)}>
                {r} rounds
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="filter-result">Result</Label>
        <Select value={result} onValueChange={(value) => onChange({ result: value })}>
          <SelectTrigger id="filter-result">
            <SelectValue placeholder="All" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            {VAULT_RESULTS.map((r) => (
              <SelectItem key={r} value={r}>
                {VAULT_RESULT_LABELS[r]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="filter-sort">Sort</Label>
        <Select value={sort} onValueChange={(value) => onChange({ sort: value as VaultSort })}>
          <SelectTrigger id="filter-sort">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="relevance">Relevance</SelectItem>
            <SelectItem value="freshness">Freshness</SelectItem>
            <SelectItem value="newest">Newest</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label>Interview date</Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input type="date" value={dateFrom} onChange={(e) => onChange({ dateFrom: e.target.value })} aria-label="From date" />
          <Input type="date" value={dateTo} onChange={(e) => onChange({ dateTo: e.target.value })} aria-label="To date" />
        </div>
      </div>
    </div>
  );
}
