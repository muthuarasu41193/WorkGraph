/** Server-only wiring: runs the sync at most once per server instance, on the live site only. */
import { isMissingRelationError } from "@/lib/db/missing-relation";
import { logRouteError } from "@/lib/security/log";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

import type { Bank } from "./build";
import { OPEN_BANK } from "./sources";
import { syncOpenBank, type ExistingRow, type OpenBankDb } from "./sync";

const RETRY_AFTER_MS = 10 * 60_000;
const PAUSE_MS = 250;
const PAGE = 1000;

type Admin = NonNullable<ReturnType<typeof createSupabaseAdminClient>>;

function check(error: unknown) {
  if (error) throw error;
}

async function readAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    check(error);
    all.push(...(data ?? []));
    if (!data || data.length < PAGE) return all;
  }
}

type StoredRow = { id: unknown; status: unknown; created_at: unknown; updated_at: unknown };

const toRow = (row: StoredRow): ExistingRow => ({
  id: String(row.id),
  status: String(row.status),
  createdAt: String(row.created_at),
  updatedAt: String(row.updated_at),
});

export function supabaseOpenBankDb(admin: Admin): OpenBankDb {
  return {
    async existing(): Promise<ExistingRow[]> {
      const rows = await readAll((from, to) =>
        admin.from("questions").select("id, status, created_at, updated_at")
          .eq("company_slug", OPEN_BANK.slug).order("id").range(from, to),
      );
      return rows.map(toRow);
    },
    async rows(ids) {
      const { data, error } = await admin.from("questions").select("id, status, created_at, updated_at").in("id", ids);
      check(error);
      return (data ?? []).map(toRow);
    },
    async contentIds() {
      const rows = await readAll((from, to) =>
        admin.from("question_content").select("question_id, questions!inner(company_slug)")
          .eq("questions.company_slug", OPEN_BANK.slug).order("question_id").range(from, to),
      );
      return rows.map((row) => String(row.question_id));
    },
    async ensureCompany(slug, name) {
      const { error } = await admin.from("question_companies").upsert({ slug, name }, { onConflict: "slug", ignoreDuplicates: true });
      check(error);
    },
    async insertQuestions(rows) {
      const { error } = await admin.from("questions").upsert(rows, { onConflict: "id", ignoreDuplicates: true });
      check(error);
    },
    async insertContent(rows) {
      const { error } = await admin.from("question_content").upsert(rows, { onConflict: "question_id", ignoreDuplicates: true });
      check(error);
    },
    async publish(ids) {
      const { error } = await admin.from("questions")
        .update({ status: "published", updated_at: new Date().toISOString() })
        .in("id", ids).eq("status", "draft");
      check(error);
    },
  };
}

/** Previews and local runs may point at the live database, so only the live site writes. */
export function syncAllowed(env: Record<string, string | undefined> = process.env): boolean {
  if (env.OPEN_QUESTIONS_SYNC === "off") return false;
  return env.VERCEL_ENV === "production" || env.OPEN_QUESTIONS_SYNC === "on";
}

let done = false;
let running: Promise<void> | null = null;
let failedAt = 0;

async function run(): Promise<void> {
  const admin = createSupabaseAdminClient();
  if (!admin) return;
  try {
    const [index, content] = await Promise.all([import("./data/index.json"), import("./data/content.json")]);
    const bank = { index: index.default, content: content.default } as Bank;
    await syncOpenBank(bank, supabaseOpenBankDb(admin), () => new Promise((resolve) => setTimeout(resolve, PAUSE_MS)));
    done = true;
  } catch (error) {
    failedAt = Date.now();
    // No question bank tables yet is not a fault.
    if (!isMissingRelationError(error)) logRouteError("questions/open-sync", error);
  }
}

/** Never throws. Cheap after the first successful run. */
export function syncOpenQuestions(): Promise<void> {
  if (done || !syncAllowed() || Date.now() - failedAt < RETRY_AFTER_MS) return Promise.resolve();
  running ??= run().finally(() => {
    running = null;
  });
  return running;
}
