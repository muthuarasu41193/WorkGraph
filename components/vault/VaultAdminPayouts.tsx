"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { formatDay } from "@/components/vault/SellerEarnings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";
import { formatInr } from "@/lib/billing/inr";
import { owedBackTotal } from "@/lib/vault/payouts";
import type { PayoutQueue, QueuedSeller } from "@/lib/vault/payouts-store";

function PayTo({ seller }: { seller: QueuedSeller }) {
  const { details } = seller;
  if (!details) return <p className="text-sm text-fg-secondary">No payout details yet, so nothing can be recorded.</p>;
  if (details.method === "upi") {
    return (
      <p className="text-sm">
        PAN {details.panMasked}. UPI {details.upiId}.
      </p>
    );
  }
  return (
    <p className="text-sm">
      PAN {details.panMasked}. Account {details.accountMasked}, IFSC {details.ifsc}. The full account number is in the
      vault_seller_payout_details table in Supabase.
    </p>
  );
}

function RecordForm({ seller }: { seller: QueuedSeller }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const id = seller.sellerId;

  async function record(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/vault/payouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sellerId: id,
          purchaseIds: seller.sales.filter((sale) => sale.state === "ready").map((sale) => sale.purchaseId),
          expectedTotalInr: seller.totals.readyInr,
          deductedInr: Number(form.get("deductedInr") || 0),
          paidOn: form.get("paidOn"),
          reference: form.get("reference"),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error ?? "The payout could not be recorded.");
      toast({ title: "Payout recorded", variant: "success" });
      router.refresh();
    } catch (err) {
      toast({ title: "Not recorded", description: err instanceof Error ? err.message : undefined, variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void record(event)} className="flex flex-wrap items-end gap-3">
      <div className="space-y-1.5">
        <Label htmlFor={`paid-on-${id}`}>Date paid</Label>
        <Input id={`paid-on-${id}`} name="paidOn" type="date" required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`reference-${id}`}>UPI or bank reference</Label>
        <Input id={`reference-${id}`} name="reference" minLength={3} maxLength={80} autoComplete="off" required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`deducted-${id}`}>Tax taken out (Rs)</Label>
        <Input id={`deducted-${id}`} name="deductedInr" type="number" min={0} step="0.01" defaultValue={0} />
      </div>
      <Button type="submit" disabled={busy}>
        {busy ? "Recording…" : "Record payout"}
      </Button>
    </form>
  );
}

function SellerBlock({ seller }: { seller: QueuedSeller }) {
  const owed = owedBackTotal(seller.sales);
  const ready = seller.sales.filter((sale) => sale.state === "ready");
  return (
    <li className="space-y-3 py-5">
      <div>
        <h2 className="text-base font-semibold">{seller.details?.legalName ?? `Seller ${seller.sellerId}`}</h2>
        <p className="text-sm">
          Ready {formatInr(seller.totals.readyInr)}
          {seller.totals.meetsMinimum ? "" : `, ${formatInr(seller.totals.shortByInr)} under the minimum`}. On hold{" "}
          {formatInr(seller.totals.onHoldInr)}.
        </p>
      </div>
      <PayTo seller={seller} />
      <ul className="text-sm text-fg-secondary">
        {ready.map((sale) => (
          <li key={sale.purchaseId}>
            {formatDay(sale.soldAt)}, {sale.guide}: {formatInr(sale.keepInr)}
          </li>
        ))}
      </ul>
      {owed > 0 ? (
        <p className="text-sm text-caution">
          {formatInr(owed)} is owed back for sales refunded after payment. The next payout takes it out
          {seller.totals.readyInr > owed ? `, so send ${formatInr(seller.totals.readyInr - owed)} less any tax.` : "."}
        </p>
      ) : null}
      {seller.details && seller.totals.meetsMinimum ? <RecordForm seller={seller} /> : null}
    </li>
  );
}

export default function VaultAdminPayouts({ queue }: { queue: PayoutQueue }) {
  return (
    <div className="space-y-8">
      {queue.sellers.length > 0 ? (
        <ul className="divide-y divide-hairline border-y border-hairline">
          {queue.sellers.map((seller) => (
            <SellerBlock key={seller.sellerId} seller={seller} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-fg-secondary">No seller has money ready to be paid.</p>
      )}
      {queue.history.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Recorded payouts</h2>
          <ul className="divide-y divide-hairline text-sm">
            {queue.history.map((payout) => (
              <li key={payout.id} className="py-2">
                {formatDay(payout.paidOn)}: {formatInr(payout.amountInr)}, reference {payout.reference}, seller{" "}
                {payout.sellerId || "(account deleted)"}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
