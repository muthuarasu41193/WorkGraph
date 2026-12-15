/** What the plan and feature editors need from the database. Injected so the rules can be tested without one. */
import type { LimitPeriod, PlanRecord } from "@/lib/plans/types";

import type { AdminWriteStore, Result } from "./store";

export type FeatureRecord = {
  key: string;
  name: string;
  description: string;
  enabled: boolean;
  aiCreditCost: number;
};

export type PlanPatch = Partial<Pick<PlanRecord, "name" | "description" | "priceUsdCents" | "durationDays" | "visible" | "active" | "sort">> & {
  previousAmountsPaise?: number[];
};

export interface CatalogStore extends Pick<AdminWriteStore, "insertAudit"> {
  readPlan(key: string): Promise<Result<PlanRecord | null>>;
  insertPlan(plan: PlanRecord, actorId: string): Promise<Result<null>>;
  updatePlan(key: string, patch: PlanPatch, actorId: string): Promise<Result<boolean>>;
  readFeature(key: string): Promise<Result<FeatureRecord | null>>;
  insertFeature(feature: Pick<FeatureRecord, "key" | "name" | "description">): Promise<Result<null>>;
  updateFeature(key: string, patch: Partial<Pick<FeatureRecord, "enabled" | "aiCreditCost">>): Promise<Result<boolean>>;
  readLimit(planKey: string, featureKey: string): Promise<Result<number | null>>;
  upsertLimit(planKey: string, featureKey: string, limit: number, period: LimitPeriod, actorId: string): Promise<Result<null>>;
}
