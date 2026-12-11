/** Text inputs to stored preferences and back. Safe to import in client components. */
import type { OnboardingDraft } from "../onboarding-draft";
import { experienceLevelSchema, jobTypeSchema } from "../validation/career-preferences";
import { toStoredPreferences, type StoredPreferences } from "./normalize";

export const PREFERENCE_CURRENCIES = ["USD", "EUR", "GBP", "INR"] as const;
export type PreferenceCurrency = (typeof PREFERENCE_CURRENCIES)[number];

export type PreferenceForm = {
  roles: string;
  locations: string;
  locationMode: "any" | "remote" | "hybrid" | "onsite";
  jobTypes: string[];
  experienceLevel: string;
  salaryMin: string;
  currency: PreferenceCurrency;
};

function list(value: string): string[] {
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

function currencyOf(value: string | undefined): PreferenceCurrency {
  return PREFERENCE_CURRENCIES.find((code) => code === value) ?? "USD";
}

/** Whole thousands. Null for anything that is not a positive number. */
export function parsePay(value: string): number | null {
  const pay = Math.round(Number(value.trim()));
  return Number.isFinite(pay) && pay > 0 ? pay : null;
}

export function formToPreferences(form: PreferenceForm): StoredPreferences {
  const salaryMin = parsePay(form.salaryMin);
  const level = experienceLevelSchema.safeParse(form.experienceLevel);
  return toStoredPreferences({
    targetRoles: list(form.roles),
    preferredLocations: list(form.locations),
    locationMode: form.locationMode,
    jobTypes: jobTypeSchema.options.filter((type) => form.jobTypes.includes(type)),
    experienceLevel: level.success ? level.data : undefined,
    ...(salaryMin ? { salaryMin, currency: form.currency, salaryPeriod: "year" as const } : {}),
  });
}

export function preferencesToForm(prefs: StoredPreferences | null): PreferenceForm {
  return {
    roles: prefs?.targetRoles?.join(", ") ?? "",
    locations: prefs?.preferredLocations?.join(", ") ?? "",
    locationMode: prefs?.locationMode ?? "any",
    jobTypes: prefs?.jobTypes ?? [],
    experienceLevel: prefs?.experienceLevel ?? "any",
    salaryMin: prefs?.salaryMin ? String(prefs.salaryMin) : "",
    currency: currencyOf(prefs?.currency),
  };
}

/**
 * Work authorization and deal-breakers are never read here: they stay on the device.
 * The location is one place ("Pune, Maharashtra, India"), so only its first part is
 * kept; splitting it would widen the preference to the whole country.
 */
export function draftToPreferences(draft: OnboardingDraft): StoredPreferences {
  return formToPreferences({
    roles: draft.role,
    locations: draft.location.split(",")[0] ?? "",
    locationMode: draft.remote || "any",
    jobTypes: draft.jobTypes,
    experienceLevel: draft.experienceLevel,
    salaryMin: draft.salary,
    currency: currencyOf(draft.salaryCurrency),
  });
}
