import { PageContainer } from "@/components/ui/page-container";
import { redirect } from "next/navigation";
import VaultSellForm from "@/components/vault/VaultSellForm";
import { getSessionUser } from "@/lib/auth/session-server";
import { getSellerDraft } from "@/lib/vault-server";
import { supabaseConfigured } from "@/lib/supabase-enabled";
import { loadResourceLinks } from "@/lib/vault/resources-store";
import { listingState } from "@/lib/vault/listing";
import { factsReady, readFactFields } from "@/lib/vault/facts-store";
import { EMPTY_FACTS } from "@/lib/vault/required-fields";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { guideProofreadEnabled } from "@/lib/vault/proofread";
import { payoutsEnabled } from "@/lib/vault/payouts";
import { DEFAULT_STUDIO_FIELDS, readStudioFields, sellerIsProven, studioReady } from "@/lib/vault/studio-store";

export const dynamic = "force-dynamic";

export default async function VaultSellPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; new?: string }>;
}) {
  const { id, new: startNew } = await searchParams;
  const user = await getSessionUser();
  if (!user) {
    redirect("/login?next=/interview-vault/sell");
  }

  let draft = null;
  if (supabaseConfigured() && !startNew) {
    try {
      draft = await getSellerDraft(user.id, id);
    } catch {
      draft = null;
    }
    // A draft that was asked for and cannot be opened is not swapped for a blank form.
    if (id && !draft) redirect("/interview-vault/dashboard");
  }

  const resources = draft ? await loadResourceLinks(draft.id) : [];

  const admin = createSupabaseAdminClient();
  const columnsReady = admin ? await studioReady(admin) : false;
  const hasFacts = admin ? await factsReady(admin) : false;
  const studioRead = columnsReady && admin && draft ? await readStudioFields(admin, [draft.id]) : null;
  const factRead = hasFacts && admin && draft ? await readFactFields(admin, [draft.id]) : null;
  // A draft whose values could not be read is not saved over with blanks.
  const studio = {
    ...((draft && studioRead?.byId.get(draft.id)) || DEFAULT_STUDIO_FIELDS),
    ready: draft ? Boolean(studioRead?.ready) : columnsReady,
    proven: await sellerIsProven(admin, user.id),
    proofread: guideProofreadEnabled(),
    payoutsOpen: payoutsEnabled(),
  };
  const facts = {
    ...((draft && factRead?.byId.get(draft.id)) || EMPTY_FACTS),
    ready: draft ? Boolean(factRead?.ready) : hasFacts,
  };

  return (
    <PageContainer width="reading">
      <VaultSellForm
        key={draft?.id ?? "new"}
        listing={draft ? listingState(draft) : "draft"}
        initialDraft={draft} initialResources={resources} studio={studio} facts={facts} />
    </PageContainer>
  );
}
