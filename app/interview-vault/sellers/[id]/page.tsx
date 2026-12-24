import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";

import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import VaultExperienceCard from "@/components/vault/VaultExperienceCard";
import { messages } from "@/lib/messages";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { supabaseConfigured } from "@/lib/supabase-enabled";
import { listPublishedExperiences } from "@/lib/vault-server";
import { publicSeller } from "@/lib/vault/seller-profile-store";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ id: string }> };

const text = messages.vaultSellerPage;

/** Null unless the seller chose to show the page and has a published guide. */
const sellerPage = cache(async (id: string) => {
  const admin = supabaseConfigured() ? createSupabaseAdminClient() : null;
  const seller = admin ? await publicSeller(admin, id) : null;
  if (!seller) return null;
  const guides = await listPublishedExperiences({}, seller.sellerId);
  if (guides.length === 0) return null;
  // The account id stays on the server.
  return { name: seller.name, guides: guides.map((guide) => ({ ...guide, seller_id: "" })) };
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const page = await sellerPage((await params).id);
  if (!page) return { robots: { index: false } };
  const title = `${text.metaTitle(page.name)} | WorkGraph`;
  const description = text.intro;
  return {
    title,
    description,
    openGraph: { title, description },
    twitter: { card: "summary", title, description },
  };
}

export default async function VaultSellerPage({ params }: PageProps) {
  const page = await sellerPage((await params).id);
  if (!page) notFound();
  const { name, guides } = page;

  return (
    <PageContainer>
      <div className="space-y-6">
        <PageHeader title={name} description={text.intro} />
        <p className="max-w-[65ch] border-t border-line pt-4 text-role-body-small text-ink-muted">
          {text.nameNote}{" "}
          <Link href="/interview-vault" className="text-primary underline underline-offset-4">
            {text.allGuides}
          </Link>
        </p>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {guides.map((guide) => (
            <li key={guide.id}>
              <VaultExperienceCard experience={guide} />
            </li>
          ))}
        </ul>
      </div>
    </PageContainer>
  );
}
