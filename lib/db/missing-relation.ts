/**
 * True when a database error means "this table or function does not exist yet".
 * Founder panel code uses it to fall back to the behaviour from before a migration
 * was applied ("legacy mode"). Any other error is a real failure and must not be
 * treated as legacy mode.
 *
 * 42P01 undefined_table, 42883 undefined_function (Postgres);
 * PGRST205 table not in schema cache, PGRST202 function not found (PostgREST).
 */
const MISSING_RELATION_CODES = new Set(["42P01", "42883", "PGRST205", "PGRST202"]);

export function isMissingRelationError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" && MISSING_RELATION_CODES.has(code);
}

/** 42703 undefined_column: the code asks for a column a migration has not added yet. */
export function isMissingColumnError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  return (error as { code?: unknown }).code === "42703";
}
