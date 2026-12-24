import * as React from "react";
import { cn } from "@/lib/utils";

export type PageWidth = "default" | "reading" | "wide";

const WIDTHS: Record<PageWidth, string> = {
  default: "max-w-[var(--layout-page-max)]",
  reading: "max-w-[var(--layout-reading-max)]",
  wide: "max-w-[var(--layout-wide-max)]",
};

type PageContainerProps = React.ComponentProps<"div"> & {
  /** "wide" for list and detail work surfaces, "reading" for prose and single forms. */
  width?: PageWidth;
  /** Vertical rhythm between page sections (default 32px). */
  gap?: "section" | "none";
};

/** Centered page content shell. The top bar reads `data-page-width` and lines up with it. */
export function PageContainer({
  className,
  width = "default",
  gap = "section",
  ...props
}: PageContainerProps) {
  return (
    <div
      data-slot="page-container"
      data-page-width={width}
      className={cn(
        "mx-auto w-full min-w-0 px-[var(--layout-gutter)]",
        WIDTHS[width],
        gap === "section" && "flex flex-col gap-[var(--layout-section-gap)]",
        className,
      )}
      {...props}
    />
  );
}
