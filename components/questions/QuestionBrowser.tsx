/** Filters, list and pages. A plain GET form, so it works without JavaScript and the address can be shared. */
import Link from "next/link";

import { QuestionList } from "@/components/questions/QuestionList";
import { Button } from "@/components/ui/button";
import {
  RECENCY_DAYS,
  filterOptions,
  filterQuery,
  filterQuestions,
  paginate,
  type QuestionFilters,
} from "@/lib/questions/filters";
import {
  DIFFICULTIES,
  DIFFICULTY_NAMES,
  LABELS,
  LABEL_NAMES,
  ROUNDS,
  ROUND_NAMES,
  type QuestionSummary,
} from "@/lib/questions/taxonomy";

function Select(props: {
  name: string;
  label: string;
  value: string;
  options: readonly (readonly [string, string])[];
  /** What the empty choice does. */
  empty?: string;
}) {
  if (props.options.length === 0) return null;
  const id = `filter-${props.name}`;
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-sm font-medium">
        {props.label}
      </label>
      <select
        id={id}
        name={props.name}
        defaultValue={props.value}
        className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
      >
        <option value="">{props.empty ?? "Any"}</option>
        {props.options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}

const same = (values: readonly string[]) => values.map((value) => [value, value] as const);

export function QuestionBrowser({
  path,
  questions,
  filters,
  companyNames,
}: {
  path: string;
  questions: readonly QuestionSummary[];
  filters: QuestionFilters;
  /** Present on the all-companies page, which then offers a company filter. */
  companyNames?: ReadonlyMap<string, string>;
}) {
  const options = filterOptions(questions);
  const matches = filterQuestions(questions, filters);
  const shown = paginate(matches, filters.page);

  return (
    <div className="space-y-4">
      {/* The key resets the fields when a link changes the address. */}
      <form key={filterQuery(filters, { page: 1 })} action={path} method="get" className="space-y-3 rounded-xl border bg-card p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {companyNames ? (
            <Select name="company" label="Company" value={filters.company ?? ""} options={[...companyNames]} />
          ) : null}
          <Select name="role" label="Role" value={filters.role ?? ""} options={same(options.roles)} />
          <Select
            name="round"
            label="Round"
            empty="Technical rounds"
            value={filters.round ?? ""}
            options={[["all", "All rounds"], ...ROUNDS.map((v) => [v, ROUND_NAMES[v]] as const)]}
          />
          <Select name="topic" label="Topic" value={filters.topic ?? ""} options={same(options.topics)} />
          <Select name="difficulty" label="Difficulty" value={filters.difficulty ?? ""} options={DIFFICULTIES.map((v) => [v, DIFFICULTY_NAMES[v]] as const)} />
          {options.hasExperienceChoice ? (
            <Select name="experience" label="Experience" value={filters.experience ?? ""} options={[["fresher", "Fresher"], ["experienced", "Experienced"]]} />
          ) : null}
          {options.hasCampusChoice ? (
            <Select name="drive" label="Hiring drive" value={filters.drive ?? ""} options={[["campus", "Campus"], ["off_campus", "Off-campus"]]} />
          ) : null}
          <Select name="location" label="Location" value={filters.location ?? ""} options={same(options.locations)} />
          {options.hasReported ? (
            <>
              <Select name="recency" label="Reported within" value={String(filters.recency ?? "")} options={RECENCY_DAYS.map((d) => [String(d), `${d} days`] as const)} />
              <Select name="label" label="Source" value={filters.label ?? ""} options={LABELS.map((v) => [v, LABEL_NAMES[v]] as const)} />
            </>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit">Show questions</Button>
          <Link href={path} className="text-sm underline">
            Clear filters
          </Link>
        </div>
      </form>

      <p className="text-sm text-muted-foreground" role="status">
        {matches.length === 1 ? "1 question" : `${matches.length} questions`}
      </p>
      <QuestionList questions={shown.items} companyNames={companyNames} />

      {shown.pages > 1 ? (
        <nav aria-label="Pages" className="flex items-center gap-4 text-sm">
          {shown.page > 1 ? (
            <Link className="underline" href={`${path}${filterQuery(filters, { page: shown.page - 1 })}`}>Previous</Link>
          ) : null}
          <span>
            Page {shown.page} of {shown.pages}
          </span>
          {shown.page < shown.pages ? (
            <Link className="underline" href={`${path}${filterQuery(filters, { page: shown.page + 1 })}`}>Next</Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
