import type { Metadata } from "next";
import { after } from "next/server";
import { SkipLink } from "@/components/a11y/SkipLink";
import VaultNav from "@/components/vault/VaultNav";
import WorkGraphProviders from "@/components/providers/WorkGraphProviders";
import Footer from "@/components/layout/Footer";
import { SignedInShell } from "@/components/shell/SignedInShell";
import { syncOpenQuestions } from "@/lib/questions/open-source/sync-server";
import { questionBankAvailable } from "@/lib/questions/server";
import { getSessionUser } from "@/lib/auth/session-server";
import { routeShareMetadata } from "@/lib/seo";

const VAULT_TITLE = "Interview Vault | WorkGraph";
const VAULT_DESCRIPTION =
  "Buy and sell real interview experiences from candidates who got the offer.";
const share = routeShareMetadata("./");

export const metadata: Metadata = {
  title: VAULT_TITLE,
  description: VAULT_DESCRIPTION,
  alternates: share.alternates,
  openGraph: {
    title: VAULT_TITLE,
    description: VAULT_DESCRIPTION,
    url: share.openGraph?.url,
  },
  twitter: {
    ...share.twitter,
    title: VAULT_TITLE,
    description: VAULT_DESCRIPTION,
  },
};

export default async function InterviewVaultLayout({ children }: { children: React.ReactNode }) {
  // Loads the bundled open-source questions after the page is sent. Nothing to do once loaded.
  after(syncOpenQuestions);

  if (await getSessionUser()) {
    return (
      <WorkGraphProviders>
        <SignedInShell>
          <main className="mx-auto w-full max-w-[1280px] px-4 py-6 lg:px-12">{children}</main>
        </SignedInShell>
      </WorkGraphProviders>
    );
  }

  return (
    <WorkGraphProviders>
      <div className="min-h-dvh bg-background">
        <SkipLink />
        <VaultNav showQuestions={await questionBankAvailable()} />
        <main id="main-content" tabIndex={-1} className="mx-auto max-w-6xl px-4 py-8 outline-none">{children}</main>
        <Footer />
      </div>
    </WorkGraphProviders>
  );
}
