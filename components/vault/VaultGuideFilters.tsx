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
} from "@/lib/vault";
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
  sort: "relevance" as VaultSort,
};

export type GuideFilters = typeof NO_GUIDE_FILTERS;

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
  const { company, role, interviewRound, difficulty, rounds, result, dateFrom, dateTo, sort } = filters;

  return (
    <div id={id} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 [&_input]:w-full [&_input]:min-w-0 [&_input]:min-h-11 [&_[data-slot=select-trigger]]:min-h-11 [&_[data-slot=select-trigger]]:w-full [&>*]:min-w-0">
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
