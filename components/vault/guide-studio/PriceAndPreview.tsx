"use client";

import { FieldLabel, Need } from "@/components/vault/guide-studio/FieldMeta";
import { ProofreadButton } from "@/components/vault/guide-studio/ProofreadButton";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatChargeLine, formatInr } from "@/lib/billing/inr";
import type { VaultRound } from "@/lib/vault";
import { GUIDE_TYPES, GUIDE_TYPE_LABELS, priceBandFor, type GuideType } from "@/lib/vault/price-bands";
import { buildFreePreview, SUMMARY_MAX, SUMMARY_MIN, summaryProblem } from "@/lib/vault/studio";

function bandText(type: GuideType, proven: boolean): string {
  const { min, max } = priceBandFor(type, proven);
  return `${formatInr(min)} to ${formatInr(max)}`;
}

export function GuideTypePicker(props: { value: GuideType; proven: boolean; onChange: (type: GuideType) => void }) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">
        What are you writing?
        <Need required />
      </legend>
      {GUIDE_TYPES.map((type) => (
        <label key={type} className="flex items-start gap-2 text-sm">
          <input
            type="radio"
            name="guide-type"
            className="mt-1"
            checked={props.value === type}
            onChange={() => props.onChange(type)}
          />
          <span>
            {GUIDE_TYPE_LABELS[type]}
            <span className="block text-xs text-muted-foreground">
              {type === "single_round" ? "One round" : "Two or more rounds"}, {bandText(type, props.proven)} before GST
            </span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

/** The seller's free summary, and exactly what a buyer sees before paying. */
export function FreeSummary(props: {
  value: string;
  onChange: (value: string) => void;
  rounds: VaultRound[];
  proofread: boolean;
  /** Shown when the summary is still too short at publish. */
  missing?: string | null;
}) {
  const problem = summaryProblem(props.value) ?? props.missing;
  const preview = buildFreePreview(props.value, props.rounds);
  return (
    <div className="space-y-1.5">
      <FieldLabel htmlFor="free-summary" required>
        Free summary
      </FieldLabel>
      <Textarea
        id="free-summary"
        rows={4}
        maxLength={SUMMARY_MAX}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        aria-invalid={Boolean(problem)}
        aria-describedby="free-summary-help"
      />
      <p id="free-summary-help" className="text-xs text-muted-foreground">
        Everyone can read this. Say what the guide covers, in {SUMMARY_MIN} to {SUMMARY_MAX} characters, with no
        contact details or links. {props.value.trim().length} so far.
      </p>
      {problem ? <p className="text-xs text-caution">{problem}</p> : null}
      {props.proofread ? <ProofreadButton text={props.value} onAccept={props.onChange} /> : null}
      <div className="space-y-2 rounded-lg border bg-muted/30 p-3" aria-label="Free preview">
        <p className="text-sm font-medium">What buyers see for free</p>
        <p className="text-sm text-muted-foreground">{preview.summary || "Your summary appears here."}</p>
        <p className="text-sm text-muted-foreground">
          {preview.opening ||
            (props.rounds[0]?.questions?.length
              ? "Your questions and answers are shown only after purchase."
              : "The first part of round one appears here.")}
        </p>
      </div>
    </div>
  );
}

export function PriceField(props: {
  value: string;
  onChange: (value: string) => void;
  guideType: GuideType;
  proven: boolean;
  problem: string | null;
  payoutsOpen: boolean;
}) {
  const band = priceBandFor(props.guideType, props.proven);
  return (
    <div className="space-y-1.5">
      <FieldLabel htmlFor="price" required>
        Price (INR, before GST)
      </FieldLabel>
      <Input
        id="price"
        type="number"
        min={band.min}
        max={band.max}
        step={1}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        aria-invalid={Boolean(props.problem)}
        aria-describedby="price-help"
      />
      <p id="price-help" className="text-xs text-muted-foreground">
        {bandText(props.guideType, props.proven)} for this guide type, {formatInr(band.suggested)} suggested.
        {props.problem ? null : ` Buyers pay ${formatChargeLine(Number(props.value) * 100)}.`} You earn on the price
        before GST. The platform fee is not final.
        {props.payoutsOpen ? "" : " Payouts are not open yet."}
      </p>
      {props.problem ? <p className="text-xs text-caution">{props.problem}</p> : null}
    </div>
  );
}
