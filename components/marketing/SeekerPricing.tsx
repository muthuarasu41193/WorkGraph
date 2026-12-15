"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BillingPeriodToggle } from "@/components/marketing/BillingPeriodToggle";
import { PassCheckout, type PassCheckoutOption } from "@/components/marketing/PassCheckout";
import { PricingFaq, type PricingFaqItem } from "@/components/marketing/PricingFaq";
import { RazorpayMark } from "@/components/marketing/RazorpayMark";
import { Text } from "@/components/ui/text";
import { repeatSavings, type SeekerBillingPeriod } from "@/lib/billing/pricing-display";
import { formatRupeeCharge, formatUsdCents } from "@/lib/billing/usd";
import type { PricingPass, PricingView } from "@/lib/plans/pricing-types";
import { cn } from "@/lib/utils";

export type SeekerPricingProps = {
  signedIn: boolean;
  taxWording: string;
  /** Plans, prices and limits. They come from the server (plan table, or the built-in plans). */
  pricing: PricingView;
  faqItems?: PricingFaqItem[];
  /** Gallery / storybook state overrides */
  state?: "populated" | "loading" | "empty" | "error";
  className?: string;
};

function limitLabel(value: number, noun: string): string {
  if (value < 0) return `Unlimited ${noun}`;
  return `${value} ${noun}`;
}

function FreeIncludes({ free }: { free: NonNullable<PricingView["free"]> }) {
  return (
    <ul className="mt-4 space-y-2 text-role-body-small text-ink-muted">
      <li>Search the job index with no account required to browse.</li>
      <li>Log applications in the tracker once you sign in.</li>
      <li>
        {limitLabel(free.coverLettersPerMonth, "cover letters per month")}.
      </li>
      <li>
        {limitLabel(free.tailoringPerMonth, "resume tailorings per month")}.
      </li>
      <li>Weekly job alerts. Daily alerts need a Pass.</li>
    </ul>
  );
}

function passLine(limit: number, unlimitedNoun: string, finiteNoun: string): string {
  return limit < 0 ? `Unlimited ${unlimitedNoun} for the Pass length.` : `${limit} ${finiteNoun} per month.`;
}

function PassIncludes({ pass }: { pass: PricingPass }) {
  return (
    <ul className="mt-4 space-y-2 text-role-body-small text-ink-muted">
      <li>{passLine(pass.coverLettersPerMonth, "cover letters", "cover letters")}</li>
      <li>{passLine(pass.tailoringPerMonth, "resume tailoring", "resume tailorings")}</li>
      <li>Daily job alerts while the Pass is active.</li>
      <li>Everything on Free stays available after the Pass ends.</li>
    </ul>
  );
}

export function SeekerPricing({
  signedIn,
  taxWording,
  pricing,
  faqItems,
  state = "populated",
  className,
}: SeekerPricingProps) {
  const [period, setPeriod] = useState<SeekerBillingPeriod>("monthly");

  const { free, passes, pro } = pricing;
  const shortest = passes[0];
  const longest = passes[passes.length - 1];
  // The shortest Pass sits behind "Monthly" and the longest behind "Annual".
  const selected = period === "annual" && passes.length > 1 ? longest : shortest;
  const savings = shortest && longest && passes.length > 1 ? repeatSavings(shortest, longest) : null;
  const annualSavingsLabel = savings
    ? `Save ${formatUsdCents(savings.cents)} vs ${savings.timesLabel} ${shortest.days}-day Passes`
    : null;

  const checkoutOptions: PassCheckoutOption[] = useMemo(
    () =>
      selected
        ? [
            {
              id: selected.id,
              label: selected.label,
              priceLabel: formatUsdCents(selected.usdCents),
              amountPaise: selected.amountPaise,
              currency: "INR",
            },
          ]
        : [],
    [selected],
  );

  if (state === "loading") {
    return (
      <div className={cn("space-y-6", className)} aria-busy="true" aria-live="polite">
        <div className="h-11 w-48 animate-pulse rounded-control bg-surface-sunken" />
        <div className="h-40 animate-pulse rounded-card bg-surface-sunken" />
        <div className="h-24 animate-pulse bg-surface-sunken" />
        <Text role="caption" className="text-ink-subtle">
          Loading pricing
        </Text>
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className={cn("border border-hairline p-4", className)} role="alert">
        <Text as="h2" role="subheading">
          Pricing could not load
        </Text>
        <Text role="body-small" className="mt-2 text-ink-muted">
          The Pass amounts did not reach this page. Refresh to try again. Free search still works.
        </Text>
      </div>
    );
  }

  if (state === "empty" || !selected) {
    return (
      <div className={cn("border-y border-hairline py-6", className)}>
        <Text role="body" className="text-ink-muted">
          No Pass lengths are listed right now. You can still create a free account.
        </Text>
        <Link href="/signup" className="mt-4 inline-flex min-h-11 items-center text-accent">
          Create a free account
        </Link>
      </div>
    );
  }

  return (
    <div className={cn("space-y-10", className)}>
      {passes.length > 1 ? (
        <BillingPeriodToggle
          period={period}
          onChange={setPeriod}
          annualSavingsLabel={period === "annual" ? annualSavingsLabel : null}
        />
      ) : null}

      {/* Asymmetric layout: free list + featured Pass + pro note. Not an identical card grid. */}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.2fr)] lg:items-start">
        {free ? (
        <section aria-labelledby="seeker-free-heading" className="border-t border-hairline pt-6">
          <Text as="h2" id="seeker-free-heading" role="subheading">
            {free.name}
          </Text>
          <Text role="body-small" className="mt-1 text-ink-muted">
            {free.description}
          </Text>
          <Text role="heading" className="mt-4 font-numeric">
            {formatUsdCents(0)}
          </Text>
          <FreeIncludes free={free} />
          <Link
            href="/signup"
            className="mt-6 inline-flex min-h-11 items-center border border-hairline bg-surface-raised px-4 text-role-body-small text-ink transition-colors duration-base ease-standard hover:border-ink"
          >
            Create a free account
          </Link>
        </section>
        ) : null}

        <section
          aria-labelledby="seeker-pass-heading"
          className="border border-hairline border-s-2 border-s-accent bg-surface-raised p-5 sm:p-6"
        >
          <p className="text-role-caption font-medium text-accent">Recommended</p>
          <Text as="h2" id="seeker-pass-heading" role="subheading" className="mt-1">
            WorkGraph Pass
          </Text>
          <Text role="body-small" className="mt-1 text-ink-muted">
            {`${selected.days}-day Pass, paid once.`}
            {period === "annual" && passes.length > 1 ? " An annual subscription is not published." : ""}
          </Text>
          <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <Text role="heading" className="font-numeric">
              {formatUsdCents(selected.usdCents)}
            </Text>
            <Text role="caption" className="text-ink-subtle">
              Charged as {formatRupeeCharge(selected.amountPaise)}.
            </Text>
          </div>
          <PassIncludes pass={selected} />
          <PassCheckout
            signedIn={signedIn}
            options={checkoutOptions}
            taxWording={taxWording}
            policyBesideBuy="Pause or cancel the day you get hired"
          />
        </section>
      </div>

      {pro ? (
      <section
        aria-labelledby="seeker-pro-heading"
        className="border-y border-hairline py-6"
      >
        <Text as="h2" id="seeker-pro-heading" role="subheading">
          {pro.name}
        </Text>
        <Text role="body" className="mt-2 max-w-2xl text-ink-muted">
          Pro is a profile flag for people who need longer access. No public price is configured,
          so this tier cannot be bought here.
        </Text>
        <Text role="body-small" className="mt-2 text-ink-subtle">
          {limitLabel(pro.coverLettersPerMonth, "cover letters per month")} when active.
        </Text>
      </section>
      ) : null}

      <aside className="space-y-3 border border-hairline bg-surface p-4">
        <Text as="h2" role="subheading">
          Refunds
        </Text>
        <Text role="body" className="text-ink-muted">
          If you buy a WorkGraph Pass by mistake, email contact@getworkgraph.com within 14 days of
          payment. Unused Pass days are refunded to the original payment method after we confirm the
          charge. A Pass that has already been used for paid features is not refundable for those
          days.
        </Text>
        <Text role="body-small">
          <Link href="/legal/terms#payments-and-refunds" className="text-accent">
            Full payments and refunds terms
          </Link>
        </Text>
      </aside>

      <div className="flex flex-wrap items-center gap-3 text-role-body-small text-ink-muted">
        <span>Payments by</span>
        <RazorpayMark />
        <span>Razorpay receives payment details only, never resume data.</span>
        <Link href="/legal/terms" className="text-accent">
          Read the terms
        </Link>
      </div>

      <PricingFaq items={faqItems} />
    </div>
  );
}
