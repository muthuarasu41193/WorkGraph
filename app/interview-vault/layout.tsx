import type { Metadata } from "next";
import { after } from "next/server";
import { SkipLink } from "@/components/a11y/SkipLink";
import VaultNav from "@/components/vault/VaultNav";
import { VaultSections } from "@/components/vault/VaultSections";
import WorkGraphProviders from "@/components/providers/WorkGraphProviders";
import Footer from "@/components/layout/Footer";
import { SignedInShell } from "@/components/shell/SignedInShell";
import { syncOpenQuestions } from "@/lib/questions/open-source/sync-server";
import { questionBankAvailable } from "@/lib/questions/server";
import { getSessionUser } from "@/lib/auth/session-server";
import { prepAvailable } from "@/lib/vault/prep-server";
import { routeShareMetadata } from "@/lib/seo";

const VAULT_TITLE = "Interview Vault | WorkGraph";
const VAULT_DESCRIPTION =
  "Read and sell interview write-ups from candidates who attended them.";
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
    const [showQuestions, showPrep] = await Promise.all([questionBankAvailable(), prepAvailable()]);
    return (
      <WorkGraphProviders>
        <SignedInShell>
          <VaultSections showQuestions={showQuestions} showPrep={showPrep} className="pt-2" />
          <main className="w-full py-8">{children}</main>
        </SignedInShell>
      </WorkGraphProviders>
    );
  }

  return (
    <WorkGraphProviders>
      <div className="min-h-dvh bg-background">
        <SkipLink />
        <VaultNav showQuestions={await questionBankAvailable()} showPrep={await prepAvailable()} />
        <main id="main-content" tabIndex={-1} className="w-full py-8 outline-none">{children}</main>
        <Footer />
      </div>
    </WorkGraphProviders>
  );
}
