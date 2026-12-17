/** Server-only counts for /admin. Head counts and one capped payments read. */
import { getAiSpendSummary, type AiSpendSummary } from "@/lib/ai";
import { toRupeePaise } from "@/lib/billing/inr";

import { failureOf, run } from "./store-supabase";
import type { Result } from "./store";

export type Overview = {
  users: Result<number>;
  paidPasses: Result<number>;
  complimentary: Result<number>;
  signups7: Result<number>;
  signups30: Result<number>;
  cash: Result<{ paise30: number; paiseAll: number; capped: boolean }>;
  ai: AiSpendSummary | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const PAYMENT_ROW_CAP = 5000;

function count(scope: string, table: string, build: (q: any) => any): Promise<Result<number>> { // eslint-disable-line @typescript-eslint/no-explicit-any
  return run(scope, async (admin) => {
    const { count: n, error } = await build(admin.from(table).select("*", { count: "exact", head: true }));
    return error ? failureOf(scope, error) : { kind: "ok", value: typeof n === "number" ? n : 0 };
  });
}

export async function loadOverview(now: Date = new Date()): Promise<Overview> {
  const nowIso = now.toISOString();
  const since = (days: number) => new Date(now.getTime() - days * DAY_MS).toISOString();
  const [users, paidPasses, complimentary, signups7, signups30, cash, ai] = await Promise.all([
    count("ov-users", "profiles", (q) => q),
    count("ov-paid", "profiles", (q) => q.in("subscription_tier", ["premium", "pro"]).or(`subscription_expires_at.is.null,subscription_expires_at.gt.${nowIso}`)),
    count("ov-comp", "access_grants", (q) => q.eq("kind", "allow").eq("scope_type", "plan").is("revoked_at", null).or(`expires_at.is.null,expires_at.gt.${nowIso}`)),
    count("ov-s7", "profiles", (q) => q.gte("created_at", since(7))),
    count("ov-s30", "profiles", (q) => q.gte("created_at", since(30))),
    run<Overview["cash"] extends Result<infer T> ? T : never>("ov-cash", async (admin) => {
      const { data, error } = await admin
        .from("payments").select("amount_paise, currency, created_at").eq("status", "paid")
        .order("created_at", { ascending: false }).limit(PAYMENT_ROW_CAP);
      if (error) return failureOf("ov-cash", error);
      const list = (data ?? []) as { amount_paise: number; currency?: string; created_at: string }[];
      const cutoff = since(30);
      let paise30 = 0, paiseAll = 0;
      for (const row of list) {
        const amount = typeof row.amount_paise === "number" ? toRupeePaise(row.amount_paise, row.currency) : 0;
        paiseAll += amount;
        if (row.created_at >= cutoff) paise30 += amount;
      }
      return { kind: "ok", value: { paise30, paiseAll, capped: list.length >= PAYMENT_ROW_CAP } };
    }),
    getAiSpendSummary().catch(() => null),
  ]);
  return { users, paidPasses, complimentary, signups7, signups30, cash, ai };
}
