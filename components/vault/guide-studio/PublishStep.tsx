"use client";

import Link from "next/link";

import { FieldProblem, Need } from "@/components/vault/guide-studio/FieldMeta";
import { MissingList } from "@/components/vault/guide-studio/MissingList";
import { FreeSummary, PriceField } from "@/components/vault/guide-studio/PriceAndPreview";
import { Button } from "@/components/ui/button";
import { formatInr } from "@/lib/billing/inr";
import type { VaultRound } from "@/lib/vault";
import { VAULT_ATTESTATION_COPY } from "@/lib/vault/attestation";
import type { ListingState } from "@/lib/vault/listing";
import type { GuideType } from "@/lib/vault/price-bands";
import type { PublishField, PublishProblem } from "@/lib/vault/required-fields";

type Props = {
  studio: { ready: boolean; proven: boolean; proofread: boolean; payoutsOpen: boolean };
  listing: ListingState;
  published: boolean;
  saving: boolean;
  summary: string;
  setSummary: (value: string) => void;
  roundsData: VaultRound[];
  price: number;
  priceInr: string;
  setPriceInr: (value: string) => void;
  guideType: GuideType;
  priceProblem: string | null;
  attestationAccepted: boolean;
  setAttestationAccepted: (value: boolean) => void;
  publish: () => Promise<void>;
  /** What still stops this guide going on sale. */
  problems: PublishProblem[];
  problemFor: (field: PublishField) => string | undefined;
  jumpTo: (problem: PublishProblem) => void;
};

/** The free summary, the price, the seller agreement and the publish button. */
export function PublishStep(props: Props) {
  const {
    studio, listing, published, saving, summary, setSummary, roundsData, price, priceInr, setPriceInr, guideType,
    priceProblem, attestationAccepted, setAttestationAccepted, publish, problems, problemFor, jumpTo,
  } = props;
  return (
    <>
            {studio.ready ? (
              <FreeSummary
                value={summary}
                onChange={setSummary}
                rounds={roundsData}
                proofread={studio.proofread}
                missing={problemFor("summary")}
              />
            ) : null}
            {published ? (
              <p className="text-sm">
                Price: {formatInr(price)} + GST. The price of a published guide cannot change.
              </p>
            ) : (
              <PriceField
                value={priceInr}
                onChange={setPriceInr}
                guideType={guideType}
                proven={studio.proven}
                payoutsOpen={studio.payoutsOpen}
                problem={priceProblem}
              />
            )}
            {listing === "live" ? null : (
            <>
            <fieldset className="space-y-2 rounded-lg border p-3">
              <legend className="px-1 text-sm font-medium">
                Seller agreement
                <Need required />
              </legend>
              <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                {VAULT_ATTESTATION_COPY.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <label className="flex min-h-11 items-start gap-2 text-sm">
                <input
                  id="agreement"
                  type="checkbox"
                  className="mt-1"
                  checked={attestationAccepted}
                  onChange={(e) => setAttestationAccepted(e.target.checked)}
                  aria-required="true"
                />
                <span>
                  I have read and agree to the{" "}
                  <Link className="text-brand underline" href="/legal/seller-terms" target="_blank">
                    Seller Terms
                  </Link>{" "}
                  and confirm the statements above. A copy is emailed to you.
                </span>
              </label>
              <FieldProblem id="agreement" message={problemFor("agreement")} />
            </fieldset>
            <Button type="button" onClick={() => void publish()} disabled={saving}>
              {listing === "hidden" ? "Put back on sale" : "Publish to marketplace"}
            </Button>
            <MissingList problems={problems} onJump={jumpTo} />
            </>
            )}
    </>
  );
}
