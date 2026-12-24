/* LEGAL REVIEW REQUIRED — DO NOT SHIP WITHOUT COUNSEL SIGN-OFF. */

import { PageContainer } from "@/components/ui/page-container";
import { SkipLink } from "@/components/a11y/SkipLink";
import Footer from "@/components/layout/Footer";
import { Logo } from "@/components/ui/Logo";
import { LegalNav } from "@/components/legal/LegalDocument";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-background">
      <SkipLink />
      <header className="border-b border-border-default bg-surface">
        <PageContainer width="reading" gap="none" className="flex flex-col gap-2 py-3">
            <Logo className="inline-flex min-h-11 self-start" />
            <LegalNav />
        </PageContainer>
      </header>
      <main id="main-content" tabIndex={-1} className="outline-none">{children}</main>
      <Footer />
    </div>
  );
}
