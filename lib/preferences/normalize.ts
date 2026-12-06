import type { CareerPreferences } from "@/lib/validation/career-preferences";

/** The part of the career preference payload that is stored. Resume fields stay on the profile. */
export type StoredPreferences = Pick<
  CareerPreferences,
  | "targetRoles"
  | "preferredLocations"
  | "locationMode"
  | "jobTypes"
  | "experienceLevel"
  | "salaryMin"
  | "currency"
  | "salaryPeriod"
>;

export function toStoredPreferences(input: CareerPreferences): StoredPreferences {
  return {
    ...(input.targetRoles?.length ? { targetRoles: input.targetRoles } : {}),
    ...(input.preferredLocations?.length ? { preferredLocations: input.preferredLocations } : {}),
    ...(input.locationMode && input.locationMode !== "any" ? { locationMode: input.locationMode } : {}),
    ...(input.jobTypes?.length ? { jobTypes: input.jobTypes } : {}),
    ...(input.experienceLevel && input.experienceLevel !== "any" ? { experienceLevel: input.experienceLevel } : {}),
    ...(input.salaryMin ? { salaryMin: input.salaryMin } : {}),
    ...(input.currency ? { currency: input.currency } : {}),
    ...(input.salaryPeriod ? { salaryPeriod: input.salaryPeriod } : {}),
  };
}

/** True when at least one preference would remove a job from the list. */
export function hasActivePreferences(prefs: StoredPreferences | null): boolean {
  if (!prefs) return false;
  const stored = toStoredPreferences(prefs);
  return Boolean(
    stored.targetRoles ||
      stored.preferredLocations ||
      stored.locationMode ||
      stored.jobTypes ||
      stored.experienceLevel ||
      (stored.salaryMin && stored.currency),
  );
}
