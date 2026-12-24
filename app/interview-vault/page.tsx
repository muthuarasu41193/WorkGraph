import { PageContainer } from "@/components/ui/page-container";
import Link from "next/link";

import VaultFrontIntro from "@/components/vault/VaultFrontIntro";
import VaultMarketplace from "@/components/vault/VaultMarketplace";
import { questionBankAvailable } from "@/lib/questions/server";
import { listPublishedExperiences } from "@/lib/vault-server";
import { supabaseConfigured } from "@/lib/supabase-enabled";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { studioReady } from "@/lib/vault/studio-store";
import { messages } from "@/lib/messages";
import { getVaultPlatformFeeRate } from "@/lib/vault/earnings";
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
  const admin = createSupabaseAdminClient();
  const studio = admin ? await studioReady(admin) : false;

  return (
    <PageContainer>
      <VaultFrontIntro feeRate={getVaultPlatformFeeRate()} studio={studio} />
      <VaultMarketplace
        initialExperiences={experiences}
        loadError={loadError}
        promo={
          showQuestions ? (
            <p className="text-role-body-small text-ink-muted">
              <Link
                href="/interview-vault/questions"
                className={cn("font-semibold text-accent underline underline-offset-4", FOCUS_RING)}
              >
                {messages.vaultFrontQuestionsLink}
              </Link>{" "}
              {messages.vaultFrontQuestionsNote}
            </p>
          ) : null
        }
      />
    </PageContainer>
  );
}
