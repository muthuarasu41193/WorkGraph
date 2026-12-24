import Link from "next/link";

import { PassCheckout, type PassCheckoutOption } from "@/components/marketing/PassCheckout";
import { Text } from "@/components/ui/text";
import type { AccountView } from "@/lib/billing/account-load";
import { statusHeadline } from "@/lib/billing/account-view";

type Props = {
  view: AccountView;
  /** Passes for sale. Empty, or checkoutAvailable false, shows the calm "not available" note. */
  options: PassCheckoutOption[];
  buyingOpen?: boolean;
  checkoutAvailable: boolean;
  priceNote: string;
};

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-card border border-hairline bg-surface-raised p-4 sm:p-5">
      <Text as="h2" id={id} role="subheading">
        {title}
      </Text>
      <div className="mt-3 space-y-2">{children}</div>
    </section>
  );
}

function Plan({ view }: { view: AccountView }) {
  const { status } = view;
  return (
    <Section id="plan-heading" title="Your plan">
      <Text role="body">{statusHeadline(status)}</Text>
      {status.kind === "paid" && status.alsoComplimentary ? (
        <Text role="body-small" className="text-ink-muted">
          You also have complimentary access from WorkGraph.
        </Text>
      ) : null}
      <Text role="caption" className="text-ink-muted">
        Passes are one-time payments. They do not auto-renew.
      </Text>
    </Section>
  );
}

function Usage({ view }: { view: AccountView }) {
  return (
    <Section id="usage-heading" title="Usage this month">
      {view.usage === null ? (
        <Text role="body-small" className="text-ink-muted">
          Usage could not be loaded right now. Try again in a moment.
        </Text>
      ) : (
        <ul className="divide-y divide-hairline">
          {view.usage.map((row) => (
            <li key={row.feature} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
              <span className="text-role-body-small text-ink">{row.label}</span>
              <span className="text-role-body-small text-ink-muted">{row.usage}</span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Payments({ view }: { view: AccountView }) {
  return (
    <Section id="payments-heading" title="Payment history">
      {view.payments === null ? (
        <Text role="body-small" className="text-ink-muted">
          Payment history could not be loaded right now. Try again in a moment.
        </Text>
      ) : view.payments.length === 0 ? (
        <Text role="body-small" className="text-ink-muted">
          No payments yet.
        </Text>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-role-body-small">
            <caption className="sr-only">Your payments, newest first</caption>
            <thead>
              <tr className="text-ink-muted">
                <th scope="col" className="py-2 pe-4 font-medium">Date</th>
                <th scope="col" className="py-2 pe-4 font-medium">For</th>
                <th scope="col" className="py-2 pe-4 font-medium">Amount</th>
                <th scope="col" className="py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {view.payments.map((row) => (
                <tr key={row.id} className="border-t border-hairline">
                  <td className="py-2 pe-4">{row.date}</td>
                  <td className="py-2 pe-4">{row.what}</td>
                  <td className="py-2 pe-4">{row.amount}</td>
                  <td className="py-2">
                    {row.statusLabel}
                    {row.refundNote ? <span className="block text-ink-muted">{row.refundNote}</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

function Buy({ options, checkoutAvailable, priceNote, buyingOpen, extend }: Pick<Props, "options" | "checkoutAvailable" | "priceNote" | "buyingOpen"> & { extend: boolean }) {
  return (
    <Section id="buy-heading" title={extend ? "Extend your Pass" : "Buy a WorkGraph Pass"}>
      {checkoutAvailable && options.length > 0 ? (
        <>
          {extend ? (
            <Text role="body-small" className="text-ink-muted">
              A new Pass adds its days after your current one ends.
            </Text>
          ) : null}
          <PassCheckout signedIn buyingOpen={buyingOpen} options={options} taxWording={priceNote} policyBesideBuy="One-time payment" />
        </>
      ) : (
        <Text role="body-small" className="text-ink-muted">
          Payments are not available right now. Please check back later. Your free features keep working.
        </Text>
      )}
      <Text role="caption">
        <Link href="/pricing" className="inline-flex min-h-11 items-center text-accent">See what is included</Link>
      </Text>
    </Section>
  );
}

export function SubscriptionView({ view, options, checkoutAvailable, priceNote, buyingOpen }: Props) {
  const showBuy = view.status.kind !== "founder";
  return (
    <div className="space-y-6">
      <Plan view={view} />
      {showBuy ? (
        <Buy options={options} checkoutAvailable={checkoutAvailable} priceNote={priceNote} buyingOpen={buyingOpen} extend={view.status.kind === "paid"} />
      ) : null}
      <Usage view={view} />
      <Payments view={view} />
    </div>
  );
}
