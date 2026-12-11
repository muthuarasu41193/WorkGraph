"use client";

import { useState } from "react";

import { companyLogoUrl } from "@/lib/applications";

/** The company's own icon, or its first letter. Used only to identify the employer. */
export function CompanyMark({ company, jobUrl }: { company: string; jobUrl?: string | null }) {
  const [failed, setFailed] = useState(false);
  const src = companyLogoUrl(company, jobUrl);

  return (
    <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-control border border-hairline bg-surface-raised">
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element -- remote favicon, no layout shift at a fixed size
        <img src={src} alt="" width={28} height={28} className="size-7" onError={() => setFailed(true)} />
      ) : (
        <span aria-hidden className="text-lg font-semibold text-ink">
          {company.trim()[0]?.toUpperCase() ?? "?"}
        </span>
      )}
    </span>
  );
}
