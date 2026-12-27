"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { FOCUS_RING } from "@/lib/focus-ring";
import { cn } from "@/lib/utils";
import { activeVaultSection, CONTRIBUTE_PAGES, vaultSections } from "@/lib/vault/nav";

type Props = { showQuestions?: boolean; showPrep?: boolean; className?: string };

const TAB = "flex min-h-11 items-center justify-center whitespace-nowrap border-b-2 px-1.5 text-role-caption sm:px-3";

export function VaultSections({ showQuestions = false, showPrep = false, className }: Props) {
  const pathname = usePathname();
  const active = activeVaultSection(pathname);
  return (
    <div className={cn("mx-auto w-full max-w-[var(--layout-page-max)] px-[var(--layout-gutter)]", className)}>
      <nav aria-label="Interview Vault" className="flex justify-between gap-1 border-b border-hairline sm:justify-start">
        {vaultSections({ showPrep, showQuestions }).map(({ key, href, label }) => (
          <Link
            key={key}
            href={href}
            aria-current={key === active ? "page" : undefined}
            className={cn(
              TAB,
              "-mb-px",
              key === active ? "border-accent font-semibold text-ink" : "border-transparent text-ink-muted hover:text-ink",
              FOCUS_RING,
            )}
          >
            {label}
          </Link>
        ))}
      </nav>
      {active === "contribute" ? (
        <nav aria-label="Contribute" className="flex gap-4">
          {CONTRIBUTE_PAGES.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center text-role-caption",
                pathname === href ? "font-semibold text-ink underline" : "text-ink-muted hover:text-ink",
                FOCUS_RING,
              )}
            >
              {label}
            </Link>
          ))}
        </nav>
      ) : null}
    </div>
  );
}
