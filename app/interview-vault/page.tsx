import Link from "next/link";

import VaultMarketplace from "@/components/vault/VaultMarketplace";
import { questionBankAvailable } from "@/lib/questions/server";
import { listPublishedExperiences } from "@/lib/vault-server";
import { supabaseConfigured } from "@/lib/supabase-enabled";

export const dynamic = "force-dynamic";

export default async function InterviewVaultPage() {
  let experiences: Awaited<ReturnType<typeof listPublishedExperiences>> = [];
  let loadError: string | null = null;

  if (!supabaseConfigured()) {
    loadError = "Interview Vault requires Supabase. Configure your environment to browse guides.";
  } else {
    try {
      experiences = await listPublishedExperiences();
    } catch {
      experiences = [];
      loadError = "Could not load Interview Vault guides. Try again shortly.";
    }
  }

  const showQuestions = await questionBankAvailable();

  return (
    <div className="space-y-6">
      {showQuestions ? (
        <Link href="/interview-vault/questions" className="block rounded-xl border bg-card p-4 hover:bg-muted">
          <span className="block font-semibold">Interview questions by company</span>
          <span className="block text-sm text-muted-foreground">
            Practise by role and round. 5 full questions free each month.
          </span>
        </Link>
      ) : null}
      <VaultMarketplace initialExperiences={experiences} loadError={loadError} />
    </div>
  );
}
