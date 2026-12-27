"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { trackVaultLink } from "@/components/vault/prep/trackLink";
import type { VaultLink } from "@/lib/vault/link-events";

/** Some of these pages do real work per view, so none is fetched ahead of a tap. */
export function SuggestionLink({
  href,
  link,
  className,
  children,
}: {
  href: string;
  link: VaultLink;
  className: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} prefetch={false} className={className} onClick={() => trackVaultLink(link)}>
      {children}
    </Link>
  );
}
