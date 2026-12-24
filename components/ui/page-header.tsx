import * as React from "react";
import { cn } from "@/lib/utils";

type PageHeaderProps = {
  title: React.ReactNode;
  /** One sentence saying what the page is for. */
  description?: React.ReactNode;
  /** Page-level buttons, shown opposite the title. */
  actions?: React.ReactNode;
  className?: string;
};

/** The one visible h1 of a signed-in page. */
export function PageHeader({ title, description, actions, className }: PageHeaderProps) {
  return (
    <header data-slot="page-header" className={cn("flex flex-wrap items-end justify-between gap-3", className)}>
      <div className="min-w-0">
        <h1 className="text-role-title text-ink">{title}</h1>
        {description ? <p className="mt-1 max-w-[65ch] text-role-body-small text-ink-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
