import { CompanyLogo } from "@/components/jobs/CompanyLogo";
import { EmptyState } from "@/components/states/EmptyState";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { ReactionButton } from "@/components/vault/ReactionButton";
import { VaultPager } from "@/components/vault/VaultPager";
import { getSessionUser } from "@/lib/auth/session-server";
import { parseBrowseParams } from "@/lib/vault/browse";
import { listBookmarkedGuideIds } from "@/lib/vault/reactions-store";
import { searchPublishedExperiences } from "@/lib/vault-server";

export const metadata: Metadata = { title: "Saved interviews | WorkGraph", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function SavedInterviewsPage({ searchParams }: PageProps) {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/interview-vault/saved");

  const { page } = parseBrowseParams(await searchParams);
  const ids = await listBookmarkedGuideIds(user.id);
  const list = await searchPublishedExperiences({ sort: "newest" }, { ids, page, preview: false }).catch(() => null);
  const saved = list?.experiences ?? [];

  return (
    <PageContainer width="reading">
      <PageHeader title="Saved interviews" description="Guides you have bookmarked." />
      {saved.length ? (
        <ul className="rounded-card border border-hairline bg-surface-raised">
          {saved.map((guide) => (
            <li key={guide.id} className="flex items-center gap-4 border-b border-hairline px-5 py-3 last:border-b-0">
              <CompanyLogo company={guide.company} />
              <Link href={`/interview-vault/${guide.id}`} className="min-w-0 flex-1 text-ink">
                <span className="block text-role-body font-semibold">{guide.company}</span>
                <span className="block text-role-caption text-ink-muted">{guide.role}</span>
              </Link>
              <ReactionButton kind="bookmark" experienceId={guide.id} initialOn signedIn />
            </li>
          ))}
        </ul>
      ) : list === null ? (
        <p role="alert" className="text-role-body text-ink-muted">
          Could not load your saved guides. Try again shortly.
        </p>
      ) : (
        <EmptyState
          title="Nothing saved yet"
          reason="Use the bookmark on any guide to keep it here."
          actionLabel="Browse experiences"
          actionHref="/interview-vault"
        />
      )}
      {list ? (
        <VaultPager
          page={list.page}
          pageCount={Math.ceil(list.total / list.page_size)}
          hrefFor={(to) => `/interview-vault/saved?page=${to}`}
        />
      ) : null}
    </PageContainer>
  );
}
