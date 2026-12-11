import { redirect } from "next/navigation";
import VaultSellForm from "@/components/vault/VaultSellForm";
import { getSessionUser } from "@/lib/auth/session-server";
import { getSellerDraft } from "@/lib/vault-server";
import { supabaseConfigured } from "@/lib/supabase-enabled";
import { loadResourceLinks } from "@/lib/vault/resources-store";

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

  return <VaultSellForm initialDraft={draft} initialResources={resources} />;
}
