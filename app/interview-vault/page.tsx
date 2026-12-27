import { PageContainer } from "@/components/ui/page-container";
import Link from "next/link";

import VaultFrontIntro from "@/components/vault/VaultFrontIntro";
import VaultMarketplace from "@/components/vault/VaultMarketplace";
import { questionBankAvailable } from "@/lib/questions/server";
import { getGuideFacets, searchPublishedExperiences, type VaultExperiencePage } from "@/lib/vault-server";
import { PAGE_SIZE, parseBrowseParams, type GuideFacets } from "@/lib/vault/browse";
import { supabaseConfigured } from "@/lib/supabase-enabled";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { studioReady } from "@/lib/vault/studio-store";
import { messages } from "@/lib/messages";
import { getVaultPlatformFeeRate } from "@/lib/vault/earnings";
import { FOCUS_RING } from "@/lib/focus-ring";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function InterviewVaultPage({ searchParams }: PageProps) {
  const { filters, page } = parseBrowseParams(await searchParams);
  let list: VaultExperiencePage = { experiences: [], total: 0, page, page_size: PAGE_SIZE };
  let facets: GuideFacets = { total: 0, interviewRounds: [], roundCounts: [] };
  let loadError: string | null = null;

  if (!supabaseConfigured()) {
    loadError = "Interview Vault requires Supabase. Configure your environment to browse guides.";
  } else {
    try {
      [list, facets] = await Promise.all([searchPublishedExperiences(filters, { page }), getGuideFacets()]);
    } catch {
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
        experiences={list.experiences}
        total={list.total}
        page={list.page}
        pageSize={list.page_size}
        filters={filters}
        facets={facets}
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
