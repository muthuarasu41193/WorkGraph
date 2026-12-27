import Link from "next/link";

import { WorkGraphLogo } from "@/components/brand/WorkGraphLogo";
import { VaultSections } from "@/components/vault/VaultSections";

/** The header for signed-out visitors. Signed-in people get the app shell with the same sections. */
export default function VaultNav({ showQuestions = false, showPrep = false }: { showQuestions?: boolean; showPrep?: boolean }) {
  return (
    <header className="sticky top-0 z-modal bg-background/95 pt-2 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex min-h-11 w-full max-w-[var(--layout-page-max)] items-center px-[var(--layout-gutter)]">
        <Link href="/interview-vault" className="flex items-center gap-2">
          <WorkGraphLogo className="h-7 w-auto" />
          <span className="text-sm font-semibold">Interview Vault</span>
        </Link>
      </div>
      <VaultSections showQuestions={showQuestions} showPrep={showPrep} />
    </header>
  );
}
