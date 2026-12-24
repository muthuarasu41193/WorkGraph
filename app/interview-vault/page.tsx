import { PageContainer } from "@/components/ui/page-container";
import Link from "next/link";

import VaultMarketplace from "@/components/vault/VaultMarketplace";
import { questionBankAvailable } from "@/lib/questions/server";
import { listPublishedExperiences } from "@/lib/vault-server";
import { supabaseConfigured } from "@/lib/supabase-enabled";
import { FOCUS_RING } from "@/lib/focus-ring";
import { cn } from "@/lib/utils";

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
    <PageContainer>
      <VaultMarketplace
        initialExperiences={experiences}
        loadError={loadError}
        promo={
          showQuestions ? (
            <Link
              href="/interview-vault/questions"
              className={cn("block rounded-card border border-hairline bg-surface-raised p-4 hover:border-accent", FOCUS_RING)}
            >
              <span className="block font-semibold">Interview questions by company</span>
              <span className="block text-sm text-muted-foreground">
                Practise by role and round. 5 full questions free each month.
              </span>
            </Link>
          ) : null
        }
      />
    </PageContainer>
  );
}
