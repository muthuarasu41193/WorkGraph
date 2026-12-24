"use client";

import { FieldLabel, FieldProblem, invalidProps, Need } from "@/components/vault/guide-studio/FieldMeta";
import { Input } from "@/components/ui/input";
import { formFieldClasses } from "@/lib/form-field-styles";
import {
  APPLIED_VIA,
  APPLIED_VIA_LABELS,
  CITY_MAX,
  EXPERIENCE_YEARS_MAX,
  INTERVIEW_MODE_LABELS,
  INTERVIEW_MODES,
  PROCESS_WEEKS_MAX,
} from "@/lib/vault/required-fields";

type TextProps = {
  value: string;
  onChange: (value: string) => void;
  problem?: string | null;
  onBlur?: () => void;
};

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const YEARS_BACK = 15;

export type MonthValue = { year: string; month: string };

/** Two lists, because browsers do not all offer a month picker. */
export function InterviewMonthField(props: {
  value: MonthValue;
  onChange: (value: MonthValue) => void;
  problem?: string | null;
}) {
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: YEARS_BACK }, (_, i) => String(thisYear - i));
  if (props.value.year && !years.includes(props.value.year)) years.push(props.value.year);
  return (
    <fieldset className="space-y-1.5" aria-describedby={props.problem ? "interview-month-problem" : undefined}>
      <legend className="text-sm font-medium">
        Interview month
        <Need required />
      </legend>
      <div className="grid grid-cols-2 gap-2">
        <select
          id="interview-month"
          aria-label="Month"
          className={formFieldClasses}
          value={props.value.month}
          onChange={(e) => props.onChange({ ...props.value, month: e.target.value })}
        >
          <option value="">Month</option>
          {MONTHS.map((name, i) => (
            <option key={name} value={String(i + 1).padStart(2, "0")}>
              {name}
            </option>
          ))}
        </select>
        <select
          aria-label="Year"
          className={formFieldClasses}
          value={props.value.year}
          onChange={(e) => props.onChange({ ...props.value, year: e.target.value })}
        >
          <option value="">Year</option>
          {years.map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </select>
      </div>
      <FieldProblem id="interview-month" message={props.problem} />
    </fieldset>
  );
}

export function InterviewModeField(props: TextProps) {
  return (
    <fieldset className="space-y-1.5" aria-describedby={props.problem ? "interview-mode-problem" : undefined}>
      <legend className="text-sm font-medium">
        How the interview was held
        <Need required />
      </legend>
      <div className="flex flex-wrap gap-x-5">
        {INTERVIEW_MODES.map((mode, i) => (
          <label key={mode} className="flex min-h-11 items-center gap-2 text-sm">
            <input
              id={i === 0 ? "interview-mode" : undefined}
              type="radio"
              name="interview-mode"
              checked={props.value === mode}
              onChange={() => props.onChange(mode)}
            />
            {INTERVIEW_MODE_LABELS[mode]}
          </label>
        ))}
      </div>
      <FieldProblem id="interview-mode" message={props.problem} />
    </fieldset>
  );
}

export function CityField(props: TextProps) {
  return (
    <div className="space-y-1.5">
      <FieldLabel htmlFor="city" required>
        City, or Remote
      </FieldLabel>
      <Input
        id="city"
        maxLength={CITY_MAX}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        onBlur={props.onBlur}
        placeholder="e.g. Pune, or Remote"
        {...invalidProps("city", props.problem)}
      />
      <FieldProblem id="city" message={props.problem} />
    </div>
  );
}

export function ExperienceField(props: TextProps) {
  return (
    <div className="space-y-1.5">
      <FieldLabel htmlFor="experience-years" required>
        Years of experience at the time
      </FieldLabel>
      <Input
        id="experience-years"
        type="number"
        min={0}
        max={EXPERIENCE_YEARS_MAX}
        step={1}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        onBlur={props.onBlur}
        placeholder="0 if you were a fresher"
        {...invalidProps("experience-years", props.problem)}
      />
      <FieldProblem id="experience-years" message={props.problem} />
    </div>
  );
}

export function ApplicationFields(props: {
  appliedVia: string;
  onAppliedVia: (value: string) => void;
  processWeeks: string;
  onProcessWeeks: (value: string) => void;
  weeksProblem?: string | null;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1.5">
        <FieldLabel htmlFor="applied-via">How you applied</FieldLabel>
        <select
          id="applied-via"
          className={formFieldClasses}
          value={props.appliedVia}
          onChange={(e) => props.onAppliedVia(e.target.value)}
        >
          <option value="">Not saying</option>
          {APPLIED_VIA.map((via) => (
            <option key={via} value={via}>
              {APPLIED_VIA_LABELS[via]}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <FieldLabel htmlFor="process-weeks">Weeks from first contact to result</FieldLabel>
        <Input
          id="process-weeks"
          type="number"
          min={0}
          max={PROCESS_WEEKS_MAX}
          step={1}
          value={props.processWeeks}
          onChange={(e) => props.onProcessWeeks(e.target.value)}
          {...invalidProps("process-weeks", props.weeksProblem)}
        />
        <FieldProblem id="process-weeks" message={props.weeksProblem} />
      </div>
    </div>
  );
}
