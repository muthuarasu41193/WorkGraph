import { PageContainer } from "@/components/ui/page-container";
import { redirect } from "next/navigation";
import VaultSellForm from "@/components/vault/VaultSellForm";
import { getSessionUser } from "@/lib/auth/session-server";
import { getSellerDraft } from "@/lib/vault-server";
import { supabaseConfigured } from "@/lib/supabase-enabled";
import { loadResourceLinks } from "@/lib/vault/resources-store";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { guideProofreadEnabled } from "@/lib/vault/proofread";
import { DEFAULT_STUDIO_FIELDS, readStudioFields, sellerIsProven, studioReady } from "@/lib/vault/studio-store";

export const dynamic = "force-dynamic";

export default async function VaultSellPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login?next=/interview-vault/sell");
  }

  let draft = null;
  if (supabaseConfigured()) {
    try {
      draft = await getSellerDraft(user.id);
    } catch {
      draft = null;
    }
  }

  const resources = draft ? await loadResourceLinks(draft.id) : [];

  const admin = createSupabaseAdminClient();
  const ready = admin ? await studioReady(admin) : false;
  const fields = ready && admin && draft ? (await readStudioFields(admin, [draft.id])).byId.get(draft.id) : null;
  const studio = {
    ...(fields ?? DEFAULT_STUDIO_FIELDS),
    ready,
    proven: await sellerIsProven(admin, user.id),
    proofread: guideProofreadEnabled(),
  };

  return (
    <PageContainer width="reading">
      <VaultSellForm initialDraft={draft} initialResources={resources} studio={studio} />
    </PageContainer>
  );
}
