/**
 * In-memory stand-in for the parts of the Supabase query builder that
 * lib/jobs-catalog.ts uses. It evaluates eq, in, or (ilike / eq), order and range,
 * and records every query so tests can check how the catalogue was read.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import type { JobRow } from "../../job-dashboard";

export function jobRow(id: number, over: Partial<JobRow> = {}): JobRow {
  return {
    id,
    external_id: `x:${id}`,
    title: "Role",
    company: "Acme",
    location: "",
    description: "",
    apply_url: `https://example.com/${id}`,
    posted_at: new Date(Date.now() - id * 60_000).toISOString(),
    source: "greenhouse",
    kind: "listing",
    classification: "employer_hiring",
    is_community: false,
    ...over,
  } as JobRow;
}

export type RecordedQuery = { head: boolean; ordered: boolean; range: [number, number] | null };

type Predicate = (row: JobRow) => boolean;

function readColumn(row: JobRow, column: string): string {
  const value = (row as unknown as Record<string, unknown>)[column];
  return value == null ? "" : String(value);
}

function parseCondition(condition: string): Predicate {
  const match = /^(\w+)\.(ilike|eq)\.(.*)$/s.exec(condition);
  if (!match) throw new Error(`unsupported filter: ${condition}`);
  const [, column, op, raw] = match;
  const value = raw.replace(/^"(.*)"$/s, "$1");
  if (op === "eq") return (row) => readColumn(row, column) === value;
  const needle = value.replace(/%/g, "").toLowerCase();
  return (row) => readColumn(row, column).toLowerCase().includes(needle);
}

/** Split an `.or()` expression on commas that are outside double quotes. */
function splitOr(expr: string): string[] {
  const parts: string[] = [];
  let quoted = false;
  let start = 0;
  for (let i = 0; i < expr.length; i += 1) {
    if (expr[i] === '"') quoted = !quoted;
    else if (!quoted && expr[i] === ",") {
      parts.push(expr.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(expr.slice(start));
  return parts;
}

export function fakeJobsClient(rows: JobRow[]) {
  const queries: RecordedQuery[] = [];

  function from() {
    const query: RecordedQuery = { head: false, ordered: false, range: null };
    const filters: Predicate[] = [];

    const builder = {
      select(_columns: string, opts?: { head?: boolean }) {
        query.head = Boolean(opts?.head);
        return builder;
      },
      eq(column: string, value: unknown) {
        filters.push((row) => (row as unknown as Record<string, unknown>)[column] === value);
        return builder;
      },
      in(column: string, values: string[]) {
        filters.push((row) => values.includes(readColumn(row, column)));
        return builder;
      },
      or(expr: string) {
        const any = splitOr(expr).map(parseCondition);
        filters.push((row) => any.some((p) => p(row)));
        return builder;
      },
      ilike(column: string, pattern: string) {
        const needle = pattern.replace(/%/g, "").toLowerCase();
        filters.push((row) => readColumn(row, column).toLowerCase().includes(needle));
        return builder;
      },
      /** Stands in for full-text search: every prefix term must appear somewhere in the posting. */
      textSearch(_column: string, query: string) {
        const words = query.split(" & ").map((term) => term.replace(/^'|':\*$/g, ""));
        filters.push((row) => {
          const text = `${row.title} ${row.company} ${row.location} ${row.description}`.toLowerCase();
          return words.every((word) => text.includes(word));
        });
        return builder;
      },
      order() {
        query.ordered = true;
        return builder;
      },
      range(start: number, end: number) {
        query.range = [start, end + 1];
        return builder;
      },
      then<T>(resolve: (value: unknown) => T) {
        queries.push(query);
        let found = rows.filter((row) => filters.every((p) => p(row)));
        if (query.head) return Promise.resolve(resolve({ data: null, count: found.length, error: null }));
        if (query.ordered) found = [...found].sort((a, b) => (b.posted_at ?? "").localeCompare(a.posted_at ?? ""));
        if (query.range) found = found.slice(query.range[0], query.range[1]);
        // PostgREST caps a response at 1,000 rows.
        return Promise.resolve(resolve({ data: found.slice(0, 1000), count: null, error: null }));
      },
    };
    return builder;
  }

  return { client: { from } as unknown as SupabaseClient, queries };
}
