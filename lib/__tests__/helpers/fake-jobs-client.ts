/**
 * In-memory stand-in for the parts of the Supabase query builder the feed uses.
 * It evaluates imatch, or/and trees, order, range and limit so tests check results.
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
    posted_at: new Date().toISOString(),
    source: "greenhouse",
    kind: "listing",
    classification: "employer_hiring",
    is_community: false,
    ...over,
  } as JobRow;
}

export type RecordedQuery = { columns: string; titlePattern?: string; ids?: number[] };

type Predicate = (row: JobRow) => boolean;

/** Split on commas that are outside quotes and parentheses. */
function splitTop(expr: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quoted = false;
  let start = 0;
  for (let i = 0; i < expr.length; i += 1) {
    const ch = expr[i];
    if (ch === '"') quoted = !quoted;
    else if (!quoted && ch === "(") depth += 1;
    else if (!quoted && ch === ")") depth -= 1;
    else if (!quoted && depth === 0 && ch === ",") {
      parts.push(expr.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(expr.slice(start));
  return parts;
}

function parseCondition(condition: string): Predicate {
  const group = /^and\((.*)\)$/s.exec(condition);
  if (group) {
    const all = splitTop(group[1]).map(parseCondition);
    return (row) => all.every((p) => p(row));
  }
  const match = /^(\w+)\.(is|gte|imatch)\.(.*)$/s.exec(condition);
  if (!match) throw new Error(`unsupported filter: ${condition}`);
  const [, column, op, raw] = match;
  const value = raw.replace(/^"(.*)"$/s, "$1");
  const read = (row: JobRow) => (row as unknown as Record<string, string | null>)[column];
  if (op === "is") return (row) => read(row) === null;
  if (op === "gte") return (row) => (read(row) ?? "") >= value;
  const regex = new RegExp(value, "i");
  return (row) => regex.test(read(row) ?? "");
}

export function fakeJobsClient(rows: JobRow[], options: { failWhen?: (query: RecordedQuery) => boolean } = {}) {
  const queries: RecordedQuery[] = [];

  function from() {
    const query: RecordedQuery = { columns: "" };
    const filters: Predicate[] = [];
    let head = false;
    let sorted = false;
    let window: [number, number] | null = null;

    const builder = {
      select(columns: string, opts?: { head?: boolean }) {
        query.columns = columns;
        head = Boolean(opts?.head);
        return builder;
      },
      eq(column: string, value: unknown) {
        filters.push((row) => (row as unknown as Record<string, unknown>)[column] === value);
        return builder;
      },
      in(column: string, values: number[]) {
        if (column === "id") query.ids = values;
        const wanted = new Set(values);
        filters.push((row) => wanted.has((row as unknown as Record<string, number>)[column]));
        return builder;
      },
      filter(column: string, op: string, value: string) {
        if (column === "title") query.titlePattern = value;
        filters.push(parseCondition(`${column}.${op}.${value}`));
        return builder;
      },
      or(expr: string) {
        const any = splitTop(expr).map(parseCondition);
        filters.push((row) => any.some((p) => p(row)));
        return builder;
      },
      order() {
        sorted = true;
        return builder;
      },
      range(start: number, end: number) {
        window = [start, end + 1];
        return builder;
      },
      limit(count: number) {
        window = [0, count];
        return builder;
      },
      then<T>(resolve: (value: unknown) => T) {
        queries.push(query);
        if (options.failWhen?.(query)) {
          return Promise.resolve(resolve({ data: null, count: null, error: { message: "timeout", code: "57014" } }));
        }
        let found = rows.filter((row) => filters.every((p) => p(row)));
        if (head) return Promise.resolve(resolve({ data: null, count: found.length, error: null }));
        // Postgres puts nulls first in a descending sort; "~" sorts after any ISO date.
        if (sorted) found = [...found].sort((a, b) => (b.posted_at ?? "~").localeCompare(a.posted_at ?? "~"));
        if (window) found = found.slice(window[0], window[1]);
        // PostgREST caps a response at 1,000 rows.
        return Promise.resolve(resolve({ data: found.slice(0, 1000), count: null, error: null }));
      },
    };
    return builder;
  }

  return { client: { from } as unknown as SupabaseClient, queries };
}
