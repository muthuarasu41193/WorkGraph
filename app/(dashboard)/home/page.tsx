import { redirect } from "next/navigation";
import { Suspense } from "react";
import VaultHome from "@/components/dashboard/vault-home/VaultHome";
import HomeDashboardSkeleton from "@/components/dashboard/home/HomeDashboardSkeleton";
import { loadHomeDashboardPageProps } from "@/lib/home-dashboard-server";

export const dynamic = "force-dynamic";

export default async function DashboardHomePage() {
  const props = await loadHomeDashboardPageProps();
  if ("redirectTo" in props) redirect(props.redirectTo);

  return (
    <Suspense fallback={<HomeDashboardSkeleton />}>
      <VaultHome profile={props.profile} recommendedJobs={props.recommendedJobs} />
    </Suspense>
  );
}
