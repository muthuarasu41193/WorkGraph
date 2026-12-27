import { CompanyLogo } from "@/components/jobs/CompanyLogo";
import { EmptyState } from "@/components/states/EmptyState";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { ReactionButton } from "@/components/vault/ReactionButton";
import { getSessionUser } from "@/lib/auth/session-server";
import { loadReactionState } from "@/lib/vault/reactions";
import { reactionStore } from "@/lib/vault/reactions-store";
import { listPublishedExperiences } from "@/lib/vault-server";

export const metadata: Metadata = { title: "Saved interviews | WorkGraph", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function SavedInterviewsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/interview-vault/saved");

  const published = await listPublishedExperiences().catch(() => []);
  const store = await reactionStore();
  const reactions = store ? await loadReactionState(store, user.id, published.map((guide) => guide.id)) : {};
  const saved = published.filter((guide) => reactions[guide.id]?.bookmarked);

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
      ) : (
        <EmptyState
          title="Nothing saved yet"
          reason="Use the bookmark on any guide to keep it here."
          actionLabel="Browse experiences"
          actionHref="/interview-vault"
        />
      )}
    </PageContainer>
  );
}
