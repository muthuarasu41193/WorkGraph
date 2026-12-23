"use client";

import { ProofreadButton } from "@/components/vault/guide-studio/ProofreadButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { VaultRound } from "@/lib/vault";
import { ROUND_FIELDS, ROUND_TEXT_MAX } from "@/lib/vault/studio";

type Props = {
  index: number;
  round: VaultRound;
  proofread: boolean;
  onChange: (patch: Partial<VaultRound>) => void;
  onRemove?: () => void;
};

/** One round of the guide template. */
export function RoundFields({ index, round, proofread, onChange, onRemove }: Props) {
  const id = (key: string) => `round-${index}-${key}`;
  return (
    <fieldset className="space-y-3 rounded-lg border p-3">
      <legend className="px-1 text-sm font-medium">Round {index + 1}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={id("name")}>Round name</Label>
          <Input id={id("name")} value={round.name} onChange={(e) => onChange({ name: e.target.value })} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={id("duration")}>Duration</Label>
          <Input
            id={id("duration")}
            value={round.duration ?? ""}
            onChange={(e) => onChange({ duration: e.target.value })}
            placeholder="e.g. 45 min"
          />
        </div>
      </div>
      {ROUND_FIELDS.map(({ key, label, hint, long }) => {
        const value = round[key] ?? "";
        const Field = long ? Textarea : Input;
        return (
          <div key={key} className="space-y-1.5">
            <Label htmlFor={id(key)}>{label}</Label>
            <Field
              id={id(key)}
              value={value}
              placeholder={hint}
              maxLength={long ? ROUND_TEXT_MAX : 120}
              {...(long ? { rows: 3 } : {})}
              onChange={(e: { target: { value: string } }) => onChange({ [key]: e.target.value })}
            />
            {proofread && long ? (
              <ProofreadButton text={value} onAccept={(text) => onChange({ [key]: text })} />
            ) : null}
          </div>
        );
      })}
      {onRemove ? (
        <Button type="button" variant="ghost" size="sm" onClick={onRemove}>
          Remove round {index + 1}
        </Button>
      ) : null}
    </fieldset>
  );
}
