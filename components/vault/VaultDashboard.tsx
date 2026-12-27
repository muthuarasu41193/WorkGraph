"use client";

import { CompanyLogo } from "@/components/jobs/CompanyLogo";
import { PageHeader } from "@/components/ui/page-header";
import { useState } from "react";
import Link from "next/link";
import { Eye, ShoppingBag, Wallet } from "lucide-react";
import { iconClass } from "@/lib/icon-styles";
import VaultCompanyEmailConfirm from "@/components/vault/VaultCompanyEmailConfirm";
import VaultEarningsChart from "@/components/vault/VaultEarningsChart";
import PayoutDetailsForm from "@/components/vault/PayoutDetailsForm";
import SellerEarningsList from "@/components/vault/SellerEarnings";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import VaultFreshness from "@/components/vault/VaultFreshness";
import CopyShareLink from "@/components/vault/CopyShareLink";
import SellerPageSettings from "@/components/vault/SellerPageSettings";
import type { SellerProfile } from "@/lib/vault/seller-profile-store";
import { guidePath } from "@/lib/vault/share-links";
import { formatInrEarnings } from "@/lib/vault/earnings";
import { messages } from "@/lib/messages";
import type { MaskedPayoutDetails } from "@/lib/vault/payouts";
import type { SellerEarnings } from "@/lib/vault/payouts-store";
import { VAULT_RESULT_LABELS, type VaultDashboardStats } from "@/lib/vault";

type Props = {
  dashboard: VaultDashboardStats;
  earnings: SellerEarnings | null;
  payoutsOpen: boolean;
  /** Null while payouts are off, or until the payout SQL is run. */
  payoutForm: { details: MaskedPayoutDetails | null; rules: string[] } | null;
  /** Null until the seller page SQL is run. */
  sellerPage: { profile: SellerProfile | null } | null;
};

export default function VaultDashboard({ dashboard, earnings, payoutsOpen, payoutForm, sellerPage }: Props) {
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [experiences, setExperiences] = useState(dashboard.experiences);

  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function deleteDraft(id: string, name: string) {
    if (!window.confirm(`Delete the draft "${name}"? You cannot bring it back.`)) return;
    setDeletingId(id);
    try {
      // Archived guides are hidden everywhere the seller or a buyer can look.
      const res = await fetch(`/api/vault/experiences/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "archived" }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error ?? "Could not delete the draft");
      setExperiences((prev) => prev.filter((exp) => exp.id !== id));
      toast({ title: "Draft deleted", variant: "success" });
    } catch (err) {
      toast({
        title: "Could not delete the draft",
        description: err instanceof Error ? err.message : "Try again",
        variant: "error",
      });
    } finally {
      setDeletingId(null);
    }
  }

  const [hidingId, setHidingId] = useState<string | null>(null);

  async function hideGuide(id: string, name: string) {
    const question = `Hide "${name}" from sale? No one new can buy it. People who bought it keep access.`;
    if (!window.confirm(question)) return;
    setHidingId(id);
    try {
      const res = await fetch(`/api/vault/experiences/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "archived" }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error ?? "Could not hide the guide");
      setExperiences((prev) => prev.map((exp) => (exp.id === id ? { ...exp, live: false, hidden: true } : exp)));
      toast({ title: "Guide hidden from sale", variant: "success" });
    } catch (err) {
      toast({
        title: "Could not hide the guide",
        description: err instanceof Error ? err.message : "Try again",
        variant: "error",
      });
    } finally {
      setHidingId(null);
    }
  }

  async function markGuideCurrent(id: string) {
    setConfirmingId(id);
    try {
      const res = await fetch(`/api/vault/experiences/${id}/confirm`, { method: "POST" });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        experience?: { content_confirmed_at?: string | null; updated_at?: string };
      };
      if (!res.ok || !data.ok) throw new Error(data.error ?? "Could not mark guide as current");
      setExperiences((prev) =>
        prev.map((exp) =>
          exp.id === id
            ? {
                ...exp,
                content_confirmed_at: data.experience?.content_confirmed_at ?? new Date().toISOString(),
                updated_at: data.experience?.updated_at ?? exp.updated_at,
                stale: false,
                stale_label: null,
                last_confirmed_label: "Last confirmed just now",
              }
            : exp,
        ),
      );
      toast({ title: "Guide marked as current", variant: "success" });
    } catch (err) {
      toast({
        title: "Could not update guide",
        description: err instanceof Error ? err.message : "Try again",
        variant: "error",
      });
    } finally {
      setConfirmingId(null);
    }
  }

  // Sales that were refunded are left out once the per-sale list has loaded.
  const money = earnings
    ? { gross: earnings.totals.grossInr, fee: earnings.totals.feeInr, net: earnings.totals.netInr }
    : { gross: dashboard.total_earnings_inr, fee: dashboard.platform_fee_inr, net: dashboard.net_earnings_inr };
  const payoutNote = payoutsOpen ? "" : ` ${messages.vaultPayouts.notOpen}`;

  const stats = [
    {
      label: "Gross (verified, before GST)",
      value: formatInrEarnings(money.gross),
      icon: Wallet,
    },
    { label: "Total views", value: dashboard.total_views.toLocaleString("en-IN"), icon: Eye },
    { label: "Verified sales", value: dashboard.total_sales.toLocaleString("en-IN"), icon: ShoppingBag },
  ];

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <PageHeader
          title="Seller Dashboard"
          description={`Earnings from verified purchases only, in Indian rupees before GST.${payoutNote}`}
          actions={
            <Button variant="outline" asChild>
              <Link href="/interview-vault/sell?new=1">Create new experience</Link>
            </Button>
          }
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map(({ label, value, icon: Icon }) => (
          <Card key={label}>
            <CardContent className="flex items-center gap-3 p-4">
              <div className="rounded-lg bg-primary/10 p-2">
                <Icon className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="text-xl font-bold">{value}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <VaultCompanyEmailConfirm />

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Fee breakdown (INR)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>
            Gross verified sales:{" "}
            <strong>{formatInrEarnings(money.gross)}</strong>
            {" · "}
            Platform fee ({dashboard.fee_rate_percent_label}):{" "}
            <strong>{formatInrEarnings(money.fee)}</strong>
            {" · "}
            Estimated net: <strong>{formatInrEarnings(money.net)}</strong>
          </p>
          <p className="text-xs text-muted-foreground" role="note">
            {dashboard.fee_policy_note} Buyers pay in rupees plus 18% GST; the GST is not part of your earnings. The fee may change before payouts open. No income or payout is guaranteed.{payoutNote}
          </p>
        </CardContent>
      </Card>

      <SellerEarningsList earnings={earnings} payoutsOpen={payoutsOpen} />

      {payoutForm ? <PayoutDetailsForm details={payoutForm.details} rules={payoutForm.rules} /> : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Sales over time</CardTitle>
        </CardHeader>
        <CardContent>
          <VaultEarningsChart salesByDay={dashboard.sales_by_day} />
        </CardContent>
      </Card>

      {sellerPage ? (
        <SellerPageSettings profile={sellerPage.profile} hasLiveGuide={experiences.some((exp) => exp.live)} />
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Your experiences</CardTitle>
        </CardHeader>
        <CardContent>
          {experiences.length > 0 ? (
            <ul className="divide-y">
              {experiences.map((exp) => (
                <li key={exp.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0 space-y-1">
                    <Link
                      href={exp.published_at ? `/interview-vault/${exp.id}` : `/interview-vault/sell?id=${exp.id}`} className="inline-flex min-h-11 items-center font-medium hover:text-primary">
                      <span className="flex items-center gap-2">{exp.company ? <CompanyLogo company={exp.company} size="sm" /> : null}{exp.company || "Untitled"} — {exp.role || "Draft"}</span>
                    </Link>
                    <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                      <span>{exp.view_count} views</span>
                      <span>{exp.sales_count} sales</span>
                      <span>
                        {formatInrEarnings(exp.earnings_inr)} verified
                      </span>
                      {exp.result ? <Badge variant="outline">{VAULT_RESULT_LABELS[exp.result]}</Badge> : null}
                    </div>
                    {exp.published_at ? (
                      <VaultFreshness
                        lastConfirmedLabel={exp.last_confirmed_label}
                        stale={exp.stale}
                        staleLabel={exp.stale_label}
                      />
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {exp.live ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={confirmingId === exp.id}
                        onClick={() => void markGuideCurrent(exp.id)}
                      >
                        {confirmingId === exp.id ? "Updating…" : "Mark guide as current"}
                      </Button>
                    ) : null}
                    {exp.live ? <CopyShareLink path={guidePath(exp.id)} /> : null}
                    {exp.live || exp.hidden ? (
                      <Button variant="outline" size="sm" asChild>
                        <Link href={`/interview-vault/sell?id=${exp.id}`}>
                          {exp.hidden ? "Edit or sell again" : "Edit guide"}
                        </Link>
                      </Button>
                    ) : null}
                    {exp.live ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={hidingId === exp.id}
                        aria-label={`Hide ${exp.company || "Untitled"} from sale`}
                        onClick={() => void hideGuide(exp.id, exp.company || "Untitled")}
                      >
                        {hidingId === exp.id ? "Hiding…" : "Hide from sale"}
                      </Button>
                    ) : null}
                    {!exp.published_at ? (
                      <>
                        <Button variant="outline" size="sm" asChild>
                          <Link href={`/interview-vault/sell?id=${exp.id}`}>Edit draft</Link>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={deletingId === exp.id}
                          aria-label={`Delete draft ${exp.company || "Untitled"}`}
                          onClick={() => void deleteDraft(exp.id, exp.company || "Untitled")}
                        >
                          {deletingId === exp.id ? "Deleting…" : "Delete draft"}
                        </Button>
                      </>
                    ) : null}
                    <Badge variant={exp.published_at ? "default" : "secondary"}>
                      {exp.hidden ? "Hidden" : exp.published_at ? "Published" : "Draft"}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              No experiences yet.{" "}
              <Link href="/interview-vault/sell" className="text-primary hover:underline">
                Create your first listing
              </Link>
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
