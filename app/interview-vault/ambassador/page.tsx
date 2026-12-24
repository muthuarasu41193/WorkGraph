import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import type { Metadata } from "next";
import Link from "next/link";

import { AmbassadorApply } from "@/components/growth/AmbassadorApply";
import { getSessionUser } from "@/lib/auth/session-server";
import { referralPath } from "@/lib/growth/ambassador";
import { ambassadorsAvailable, supabaseAmbassadorStore } from "@/lib/growth/ambassador-store";
import { ambassadorsEnabled } from "@/lib/growth/flags";
import { getAppBaseUrl } from "@/lib/email/workgraph-mail";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Campus ambassadors | WorkGraph",
  description: "Help students at your college find honest interview preparation.",
  robots: { index: false, follow: false },
};

export default async function AmbassadorPage() {
  if (!ambassadorsEnabled() || !(await ambassadorsAvailable())) {
    return (
      <PageContainer width="reading">
        <PageHeader title="Campus ambassadors" description="This programme is not open yet." />
      </PageContainer>
    );
  }
  const user = await getSessionUser();
  const mine = user ? await supabaseAmbassadorStore.mine(user.id) : null;

  return (
    <PageContainer width="reading">
      <PageHeader title="Campus ambassadors" />
      <p>
        Share WorkGraph with students at your college. We count the people who sign up with your link. We promise no pay,
        prize or job. Any thank-you is decided later and told to you first.
      </p>
      {!user ? (
        <p>
          <Link className="underline" href="/login?next=/interview-vault/ambassador">Sign in</Link> to apply.
        </p>
      ) : mine?.status === "approved" ? (
        <div className="space-y-2 rounded-xl border p-4">
          <p>Your link:</p>
          <p className="break-all font-mono text-sm">{`${getAppBaseUrl()}${referralPath(mine.code)}`}</p>
          <p className="text-sm text-muted-foreground">Sign-ups through your link: {mine.referrals}</p>
        </div>
      ) : mine?.status === "pending" ? (
        <p>Your application for {mine.college} is waiting for review.</p>
      ) : mine?.status === "rejected" ? (
        <p>We could not accept your application this time.</p>
      ) : (
        <AmbassadorApply />
      )}
      <p className="text-xs text-muted-foreground">
        We keep your college name and referral counts while you are an ambassador. See the{" "}
        <Link className="underline" href="/legal/privacy">privacy notice</Link>. Not reviewed by a lawyer.
      </p>
    </PageContainer>
  );
}
