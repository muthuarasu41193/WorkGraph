/** The bundled open-source bank's public facts. Server-only by size; question text is not here. */
import index from "./data/index.json";
import type { OpenQuestionMeta } from "./types";

const byId = new Map((index as OpenQuestionMeta[]).map((meta) => [meta.id, meta]));

/** Null for a question WorkGraph or a candidate wrote. */
export function openQuestion(id: string): OpenQuestionMeta | null {
  return byId.get(id) ?? null;
}
