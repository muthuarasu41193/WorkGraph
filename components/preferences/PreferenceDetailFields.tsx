"use client"

import { Input } from "@/components/ui/input"
import { PREFERENCE_CURRENCIES, type PreferenceForm } from "@/lib/preferences/form"
import { experienceLevelSchema, jobTypeSchema } from "@/lib/validation/career-preferences"

export const PREFERENCE_SELECT_CLASS =
  "mt-1 block min-h-11 w-full rounded-control border border-hairline bg-surface-raised px-2 text-role-body-small text-ink"

type Details = Pick<PreferenceForm, "jobTypes" | "experienceLevel" | "salaryMin" | "currency">

/** Job type, experience level and minimum pay. Shared by Profile and onboarding. */
export function PreferenceDetailFields({
  value,
  onChange,
}: {
  value: Details
  onChange: (partial: Partial<Details>) => void
}) {
  function toggleType(type: string) {
    const jobTypes = value.jobTypes.includes(type)
      ? value.jobTypes.filter((item) => item !== type)
      : [...value.jobTypes, type]
    onChange({ jobTypes })
  }

  return (
    <div className="space-y-3">
      <fieldset>
        <legend className="text-role-caption text-ink-muted">Job type</legend>
        <div className="flex flex-wrap gap-x-4">
          {jobTypeSchema.options.map((type) => (
            <label key={type} className="inline-flex min-h-11 items-center gap-2 text-role-body-small text-ink">
              <input type="checkbox" checked={value.jobTypes.includes(type)} onChange={() => toggleType(type)} />
              {type}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block text-role-caption text-ink-muted">
        Experience level
        <select
          className={PREFERENCE_SELECT_CLASS}
          value={value.experienceLevel}
          onChange={(event) => onChange({ experienceLevel: event.target.value })}
        >
          {experienceLevelSchema.options.map((level) => (
            <option key={level} value={level}>
              {level === "any" ? "Any level" : level}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-2">
        <label className="block text-role-caption text-ink-muted">
          Minimum yearly pay, in thousands
          <Input
            className="mt-1 min-h-11"
            inputMode="numeric"
            autoComplete="off"
            value={value.salaryMin}
            onChange={(event) => onChange({ salaryMin: event.target.value })}
          />
        </label>
        <label className="block text-role-caption text-ink-muted">
          Currency
          <select
            className={PREFERENCE_SELECT_CLASS}
            value={value.currency}
            onChange={(event) => {
              const currency = PREFERENCE_CURRENCIES.find((code) => code === event.target.value)
              if (currency) onChange({ currency })
            }}
          >
            {PREFERENCE_CURRENCIES.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-role-caption text-ink-muted">Postings that do not state pay are still shown.</p>
    </div>
  )
}
