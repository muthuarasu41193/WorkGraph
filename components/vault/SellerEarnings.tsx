import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatInr } from "@/lib/billing/inr";
import { messages } from "@/lib/messages";
import { VAULT_PAYOUT_MIN_INR, type Sale } from "@/lib/vault/payouts";
import type { SellerEarnings as Earnings } from "@/lib/vault/payouts-store";

const copy = messages.vaultPayouts;

/** A fixed time zone, so the server and the browser print the same day. */
export function formatDay(value: string): string {
  return new Date(value).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

function stateLabel(sale: Sale): string {
  if (sale.state === "ready") return copy.ready;
  if (sale.state === "paid") return copy.paidOn(formatDay(sale.paidOn ?? sale.soldAt));
  if (sale.state === "refunded") return sale.refundedAfterPayment ? copy.refundedAfterPayment : copy.refunded;
  return sale.readyOn ? copy.onHoldUntil(formatDay(sale.readyOn)) : copy.onHold;
}

function SalesTable({ sales }: { sales: Sale[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{copy.date}</TableHead>
          <TableHead>{copy.guide}</TableHead>
          <TableHead className="text-right">{copy.price}</TableHead>
          <TableHead className="text-right">{copy.share}</TableHead>
          <TableHead className="text-right">{copy.keep}</TableHead>
          <TableHead>{copy.state}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {sales.map((sale) => (
          <TableRow key={sale.purchaseId}>
            <TableCell className="whitespace-nowrap">{formatDay(sale.soldAt)}</TableCell>
            <TableCell>{sale.guide}</TableCell>
            <TableCell className="text-right">{formatInr(sale.priceInr)}</TableCell>
            <TableCell className="text-right">{formatInr(sale.feeInr)}</TableCell>
            <TableCell className="text-right">{formatInr(sale.keepInr)}</TableCell>
            <TableCell className="whitespace-nowrap">{stateLabel(sale)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export default function SellerEarnings({ earnings, payoutsOpen }: { earnings: Earnings | null; payoutsOpen: boolean }) {
  if (!earnings) {
    return (
      <p className="text-role-body text-fg-secondary" role="status">
        {copy.loadFailed}
      </p>
    );
  }
  const { totals, sales, payouts } = earnings;
  return (
    <section aria-labelledby="vault-sales-heading" className="space-y-3 border-t border-hairline pt-5">
      <h2 id="vault-sales-heading" className="text-lg font-semibold">
        {copy.salesTitle}
      </h2>
      <p className="text-role-body text-fg-primary">
        {copy.readyTotal} <strong>{formatInr(totals.readyInr)}</strong>. {copy.onHoldTotal}{" "}
        <strong>{formatInr(totals.onHoldInr)}</strong>. {copy.paidTotal} <strong>{formatInr(totals.paidInr)}</strong>.
      </p>
      <p className="text-sm text-fg-secondary">
        {payoutsOpen ? copy.minimum(formatInr(VAULT_PAYOUT_MIN_INR)) : copy.notOpen}
        {payoutsOpen && !totals.meetsMinimum ? ` ${copy.short(formatInr(totals.shortByInr))}` : ""}
      </p>
      {sales.length > 0 ? <SalesTable sales={sales} /> : <p className="text-sm text-fg-secondary">{copy.noSales}</p>}
      {payouts.length > 0 ? (
        <div className="space-y-1">
          <h3 className="text-sm font-semibold">{copy.historyTitle}</h3>
          <ul className="divide-y divide-hairline text-sm">
            {payouts.map((payout) => (
              <li key={payout.id} className="py-2">
                {copy.historyLine(formatInr(payout.amountInr), formatDay(payout.paidOn), payout.reference)}
                {payout.deductedInr > 0 ? ` ${copy.deducted(formatInr(payout.deductedInr))}` : ""}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
