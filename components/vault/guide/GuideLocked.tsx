"use client";

import Link from "next/link";
import Script from "next/script";
import { Lock } from "lucide-react";

import { Button } from "@/components/ui/button";
import { CHECKOUT_SRC, useVaultCheckout } from "@/components/vault/guide/useVaultCheckout";
import { formatChargeLine, formatInr } from "@/lib/billing/inr";
import { CHECKOUT_CLOSED_MESSAGE } from "@/lib/billing/region";
import type { LockedContents } from "@/lib/vault/reading";

const REFUND_TERMS_HREF = "/legal/terms#payments-and-refunds";

type Props = {
  experience: { id: string; company: string; role: string; price_inr: number };
  contents: LockedContents;
  lastConfirmed: string;
  opening: string;
  resourceCount: number;
  buyingOpen: boolean;
  isLoggedIn: boolean;
};

/** What a buyer gets, by name and count, and the way to get it. */
export function GuideLocked({ experience, contents, lastConfirmed, opening, resourceCount, buyingOpen, isLoggedIn }: Props) {
  const { purchasing, loadScript, unlock } = useVaultCheckout(experience, isLoggedIn);
  const { rounds, questionCount, sections } = contents;
  const counts = [
    `${rounds.length} ${rounds.length === 1 ? "round" : "rounds"}`,
    questionCount ? `${questionCount} ${questionCount === 1 ? "question" : "questions"}` : "",
    resourceCount ? `${resourceCount} ${resourceCount === 1 ? "link" : "links"} to the seller's videos and files` : "",
  ].filter(Boolean);

  return (
    <>
      {loadScript ? <Script src={CHECKOUT_SRC} strategy="afterInteractive" /> : null}
      {opening ? (
        <section aria-labelledby="opening" className="space-y-1">
          <h2 id="opening" className="text-role-card-title text-ink">
            How round one starts
          </h2>
          <p className="text-role-body text-ink-muted">{opening}</p>
        </section>
      ) : null}

      <section aria-labelledby="what-you-get" className="space-y-4 border-t border-hairline pt-6">
        <div>
          <h2 id="what-you-get" className="text-role-subheading text-ink">
            What you get
          </h2>
          <p className="text-role-body-small text-ink-muted">{counts.join(" · ")}</p>
          <p className="text-role-caption text-ink-muted">{lastConfirmed}</p>
        </div>
        {rounds.length ? (
          <ol className="rounded-card border border-hairline bg-surface-raised">
            {rounds.map((round, index) => (
              <li key={index} className="flex items-center gap-3 border-b border-hairline px-4 py-3 last:border-b-0">
                <span className="w-6 text-role-caption tabular-nums text-ink-muted">{index + 1}</span>
                <span className="min-w-0 flex-1 text-role-body text-ink [overflow-wrap:anywhere]">{round.name}</span>
                {round.questionCount ? (
                  <span className="text-role-caption tabular-nums text-ink-muted">
                    {round.questionCount === 1 ? "1 question" : `${round.questionCount} questions`}
                  </span>
                ) : null}
              </li>
            ))}
          </ol>
        ) : null}
        {sections.length ? (
          <p className="text-role-body-small text-ink-muted">
            <span className="font-semibold text-ink">Includes:</span> {sections.join(", ")}
          </p>
        ) : null}

        <div className="space-y-2 rounded-card border border-accent bg-accent-wash p-4">
          <p className="flex items-center gap-2 text-role-body font-semibold text-ink">
            <Lock className="size-4" aria-hidden />
            {formatInr(experience.price_inr)} + GST
          </p>
          {!buyingOpen ? (
            <p className="text-role-body-small text-ink-muted">{CHECKOUT_CLOSED_MESSAGE}</p>
          ) : (
            <>
              <Button onClick={() => void unlock()} disabled={purchasing} className="min-h-11 w-full sm:w-auto">
                {purchasing ? "Processing…" : `Unlock for ${formatInr(experience.price_inr)} + GST`}
              </Button>
              <p className="text-role-caption text-ink-muted">
                You will be charged {formatChargeLine(experience.price_inr * 100)}.
              </p>
              <p className="text-role-caption text-ink-muted">
                Refunds follow the{" "}
                <Link href={REFUND_TERMS_HREF} className="underline underline-offset-2 hover:text-ink">
                  Terms payments section
                </Link>
                .
              </p>
            </>
          )}
        </div>
      </section>
    </>
  );
}
