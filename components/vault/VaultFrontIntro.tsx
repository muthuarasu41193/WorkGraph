import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatInr } from "@/lib/billing/inr";
import { messages } from "@/lib/messages";
import { vaultEarningsTable } from "@/lib/vault/earnings";
import { PROVEN_SELLER } from "@/lib/vault/price-bands";

const SECTION = "border-t border-hairline pt-6";

/** Top of the Interview Vault front page: what it is, what a seller keeps and how to sell. */
export default function VaultFrontIntro({ feeRate, studio }: { feeRate: number; studio: boolean }) {
  const table = vaultEarningsTable(feeRate);
  const { feePercentLabel } = table;
  // Single round notes and the higher ceiling need the guide studio columns.
  const types = studio ? table.types : table.types.filter(({ type }) => type === "full_guide");

  return (
    <>
      <header>
        <h1 className="text-role-title text-ink">{messages.vaultFrontTitle}</h1>
        <p className="mt-2 max-w-[60ch] text-role-body text-ink-muted">{messages.vaultFrontIntro}</p>
        <div className="mt-4 grid max-w-md grid-cols-1 gap-3 sm:grid-cols-2">
          <Button asChild variant="secondary" size="lg">
            <a href="#guides">{messages.vaultFrontRead}</a>
          </Button>
          <Button asChild variant="secondary" size="lg">
            <Link href="/interview-vault/sell">{messages.vaultFrontSell}</Link>
          </Button>
        </div>
      </header>

      <section aria-labelledby="vault-keep" className={SECTION}>
        <h2 id="vault-keep" className="text-role-subheading text-ink">
          {messages.vaultFrontKeepTitle}
        </h2>
        <p className="mt-1 max-w-[65ch] text-role-body-small text-ink-muted">
          {messages.vaultFrontKeepNote(feePercentLabel)}
        </p>
        <p className="mt-1 text-role-body-small font-medium text-ink">{messages.vaultFrontPayoutStatus}</p>
        <div className="mt-4 grid gap-6 md:grid-cols-2 md:gap-10">
          {types.map(({ type, label, rows }) => (
            <Table key={type}>
              <TableCaption className="text-role-body-small font-semibold text-ink">{label}</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-0">{messages.vaultFrontPrice}</TableHead>
                  <TableHead className="text-right">{messages.vaultFrontShare}</TableHead>
                  <TableHead className="px-0 text-right">{messages.vaultFrontYouKeep}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.kind}>
                    <TableCell className="px-0">
                      {formatInr(row.priceInr)}
                      <span className="block text-role-caption text-ink-muted">
                        {messages.vaultFrontRowKind[row.kind]}
                      </span>
                    </TableCell>
                    <TableCell className="text-right text-ink-muted">{formatInr(row.shareInr)}</TableCell>
                    <TableCell className="px-0 text-right font-semibold">{formatInr(row.keepInr)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ))}
        </div>
        {studio ? (
          <p className="mt-3 text-role-caption text-ink-muted">
            {messages.vaultFrontProvenNote(
              PROVEN_SELLER.minSales,
              PROVEN_SELLER.minRatings,
              PROVEN_SELLER.minRating,
              formatInr(PROVEN_SELLER.fullGuideMax),
            )}
          </p>
        ) : null}
      </section>

      <div className={`grid gap-8 md:grid-cols-2 md:gap-10 ${SECTION}`}>
        <section aria-labelledby="vault-how">
          <h2 id="vault-how" className="text-role-subheading text-ink">
            {messages.vaultFrontHowTitle}
          </h2>
          <ol className="mt-3 list-decimal space-y-3 pl-5 text-role-body-small marker:text-ink-muted">
            {messages.vaultFrontSteps.map((step) => (
              <li key={step.title}>
                <span className="font-semibold text-ink">{step.title}.</span>{" "}
                <span className="text-ink-muted">{step.body}</span>
              </li>
            ))}
          </ol>
        </section>
        <section aria-labelledby="vault-need">
          <h2 id="vault-need" className="text-role-subheading text-ink">
            {messages.vaultFrontNeedTitle}
          </h2>
          <ul className="mt-3 text-role-body-small text-ink-muted">
            {messages.vaultFrontNeeds.map((need) => (
              <li key={need} className="border-b border-hairline py-2 first:pt-0 last:border-0">
                {need}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
