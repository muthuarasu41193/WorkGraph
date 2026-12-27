import Link from "next/link";

import { Button } from "@/components/ui/button";

/** Previous and next links for a list that is paged on the server. */
export function VaultPager({ page, pageCount, hrefFor }: { page: number; pageCount: number; hrefFor: (page: number) => string }) {
  if (pageCount <= 1) return null;
  const link = (to: number, label: string) =>
    to >= 1 && to <= pageCount ? (
      <Button asChild variant="outline" className="min-h-11">
        <Link href={hrefFor(to)}>{label}</Link>
      </Button>
    ) : (
      <Button type="button" variant="outline" className="min-h-11" disabled>
        {label}
      </Button>
    );

  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-3">
      {link(page - 1, "Previous")}
      <span className="text-role-caption tabular-nums text-ink-muted">
        Page {Math.min(page, pageCount)} of {pageCount}
      </span>
      {link(page + 1, "Next")}
    </nav>
  );
}
