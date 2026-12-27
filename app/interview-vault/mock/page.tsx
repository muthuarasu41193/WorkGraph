import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { EmptyState } from "@/components/states/EmptyState";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { MockSetup } from "@/components/vault/ai/MockSetup";
import { getSessionUser } from "@/lib/auth/session-server";
import { loadMockPool, vaultAiAvailable } from "@/lib/vault/ai-server";

export const metadata: Metadata = { title: "Mock interview | WorkGraph", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type PageProps = { searchParams: Promise<{ guide?: string; topic?: string }> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function MockInterviewPage({ searchParams }: PageProps) {
  const { guide, topic } = await searchParams;
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/interview-vault/mock");
  if (!(await vaultAiAvailable())) redirect("/interview-vault");

  const experienceId = typeof guide === "string" && UUID.test(guide) ? guide : undefined;
  const wanted = typeof topic === "string" ? topic.slice(0, 120) : undefined;
  const all = await loadMockPool(user.id, experienceId);
  // The topic comes from the link, so the form cannot widen it: offer only what has it.
  const pool = wanted ? all.filter((question) => question.topic.toLowerCase() === wanted.toLowerCase()) : all;
  const roles = [...new Set(pool.map((question) => question.role).filter(Boolean))].sort((a, b) => a.localeCompare(b));

  return (
    <PageContainer width="reading">
      <div className="space-y-6">
        <PageHeader
          title="Mock interview"
          description={
            experienceId
              ? "Questions from this guide, one at a time."
              : "Questions from the guides you bought and the bank questions you have opened, one at a time."
          }
        />
        {wanted ? <p className="text-role-body text-ink">Topic: {wanted}</p> : null}
        {pool.length ? (
          <MockSetup roles={roles} experienceId={experienceId} topic={wanted} />
        ) : wanted && all.length ? (
          <EmptyState
            title="No open question on this topic"
            reason="You can run a mock on your other questions."
            actionLabel="Practise any topic"
            actionHref="/interview-vault/mock"
          />
        ) : (
          <EmptyState
            title="No questions to practise yet"
            reason="Open a question in the bank or buy a guide with questions, then come back."
            actionLabel="Browse guides"
            actionHref="/interview-vault"
          />
        )}
      </div>
    </PageContainer>
  );
}
