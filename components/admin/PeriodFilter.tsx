import Link from "next/link";

import { Button } from "@/components/ui/button";
import { PERIODS, parsePeriod, type Period } from "@/lib/admin/period";
import { formFieldClasses } from "@/lib/form-field-styles";
import { cn } from "@/lib/utils";

const CHIP = "inline-flex min-h-11 items-center rounded-control border border-hairline px-3 hover:border-ink aria-[current=true]:bg-surface-sunken aria-[current=true]:font-medium";

/**
 * Quick periods and a From / To pair. Plain links and a GET form, so the choice lives in the address.
 * `keep` holds the page's other filters. `period` is null when no dates are chosen.
 */
export function PeriodFilter({ path, period, keep = {}, allLabel }: {
  path: string;
  period: Pick<Period, "key" | "from" | "to"> | null;
  keep?: Record<string, string | undefined>;
  /** Set on list pages, where "no date filter" is a choice. */
  allLabel?: string;
}) {
  const kept = Object.entries(keep).filter((entry): entry is [string, string] => Boolean(entry[1]));
  const href = (range?: string) => {
    const text = new URLSearchParams([...kept, ...(range ? [["range", range]] : [])]).toString();
    return text ? `${path}?${text}` : path;
  };
  // Paging and status links carry a quick period as its dates; keep its chip marked.
  const now = new Date();
  const matches = (key: (typeof PERIODS)[number]["key"]) => {
    if (!period) return false;
    if (period.key !== "custom") return period.key === key;
    const preset = parsePeriod({ range: key }, now);
    return preset.from === period.from && preset.to === period.to;
  };
  return (
    <div className="mb-6 flex flex-wrap items-end gap-x-6 gap-y-3">
      <nav aria-label="Choose a period" className="flex flex-wrap gap-2 text-role-body-small">
        {allLabel ? <Link href={href()} aria-current={period ? undefined : "true"} className={CHIP}>{allLabel}</Link> : null}
        {PERIODS.map((p) => (
          <Link key={p.key} href={href(p.key)} aria-current={matches(p.key) ? "true" : undefined} className={CHIP}>{p.label}</Link>
        ))}
      </nav>
      <form method="get" action={path} aria-label="Choose dates" className="flex flex-wrap items-end gap-2">
        {kept.map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
        {(["from", "to"] as const).map((name) => (
          <label key={name} className="flex flex-col gap-1 text-role-caption text-fg-secondary">
            {name === "from" ? "From" : "To"}
            <input type="date" name={name} defaultValue={period?.[name] ?? ""} className={cn(formFieldClasses, "h-11 w-40")} />
          </label>
        ))}
        <Button type="submit" variant="outline">Show</Button>
      </form>
    </div>
  );
}
