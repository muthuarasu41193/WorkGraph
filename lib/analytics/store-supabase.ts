/** Service-role store for the cost assumptions. Server-only. A missing table is reported as "missing", never thrown. */
import { failureOf, run, supabaseAdminStore } from "@/lib/admin/store-supabase";

import { assumptionsFromRow } from "./assumptions";
import type { AnalyticsStore } from "./actions";

export const supabaseAnalyticsStore: AnalyticsStore = {
  readAssumptions: () =>
    run("analytics-assumptions-read", async (admin) => {
      const { data, error } = await admin
        .from("business_cost_assumptions")
        .select("payment_fee_percent, payment_fixed_fee_inr, usd_inr_rate")
        .limit(1);
      if (error) return failureOf("analytics-assumptions-read", error);
      const row = ((data ?? []) as Record<string, unknown>[])[0];
      return { kind: "ok", value: assumptionsFromRow(row) };
    }),

  writeAssumptions: (values, actorId) =>
    run("analytics-assumptions-write", async (admin) => {
      const { error } = await admin.from("business_cost_assumptions").upsert(
        {
          id: true,
          payment_fee_percent: values.paymentFeePercent,
          payment_fixed_fee_inr: values.paymentFixedFeeInr,
          usd_inr_rate: values.usdInrRate,
          updated_by: actorId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" },
      );
      return error ? failureOf("analytics-assumptions-write", error) : { kind: "ok", value: null };
    }),

  insertAudit: (entry) => supabaseAdminStore.insertAudit(entry),
};
