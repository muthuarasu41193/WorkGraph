import Link from "next/link";

import { PeriodFilter } from "@/components/admin/PeriodFilter";
import type { PeriodKey } from "@/lib/admin/period";

const CHIP = "inline-flex min-h-11 items-center rounded-control border border-hairline px-3 hover:border-ink aria-[current=true]:bg-surface-sunken aria-[current=true]:font-medium";

/** Status chips and dates for a review list. Each keeps the other's choice. */
export function ListFilters({ path, dates, status, statuses }: {
  path: string;
  dates: { key: PeriodKey; from: string; to: string } | null;
  status: string | undefined;
  statuses: Record<string, string>;
}) {
  const range = dates ? { from: dates.from, to: dates.to } : {};
  const href = (next?: string) => {
    const text = new URLSearchParams(Object.entries({ status: next, ...range }).filter((e): e is [string, string] => Boolean(e[1]))).toString();
    return text ? `${path}?${text}` : path;
  };
  return (
    <div>
      <nav aria-label="Filter by status" className="mb-3 flex flex-wrap gap-2 text-role-body-small">
        <Link href={href()} aria-current={status ? undefined : "true"} className={CHIP}>Any status</Link>
        {Object.entries(statuses).map(([key, label]) => (
          <Link key={key} href={href(key)} aria-current={status === key ? "true" : undefined} className={CHIP}>{label}</Link>
        ))}
      </nav>
      <PeriodFilter path={path} period={dates} allLabel="All time" keep={{ status }} />
    </div>
  );
}
