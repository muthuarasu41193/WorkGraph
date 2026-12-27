import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { MockRun } from "@/components/vault/ai/MockRun";
import { getSessionUser } from "@/lib/auth/session-server";
import { mockView } from "@/lib/vault/ai-mock";
import { productionAiDeps, vaultAiAvailable } from "@/lib/vault/ai-server";

export const metadata: Metadata = { title: "Mock interview | WorkGraph", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function MockSessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=/interview-vault/mock/${id}`);
  if (!(await vaultAiAvailable())) redirect("/interview-vault");
  const view = UUID.test(id) ? await mockView(user.id, id, productionAiDeps()) : null;
  if (!view) notFound();

  return (
    <PageContainer width="reading">
      <div className="space-y-6">
        <PageHeader title="Mock interview" />
        <MockRun view={view} />
      </div>
    </PageContainer>
  );
}
