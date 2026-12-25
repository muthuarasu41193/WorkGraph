"use client";

import { Trash2 } from "lucide-react";
import { FieldLabel, FieldProblem, invalidProps, Need } from "@/components/vault/guide-studio/FieldMeta";
import { ProofreadButton } from "@/components/vault/guide-studio/ProofreadButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { iconClass } from "@/lib/icon-styles";
import type { VaultRound } from "@/lib/vault";
import { roundHasContent } from "@/lib/vault/form-controls";
import { plainText, ROUND_FIELDS, ROUND_TEXT_MAX } from "@/lib/vault/studio";

type Props = {
  index: number;
  round: VaultRound;
  proofread: boolean;
  onChange: (patch: Partial<VaultRound>) => void;
  onRemove?: () => void;
  /** Set once the seller has tried to publish. */
  showProblems: boolean;
};

/** One round of the guide template. */
export function RoundFields({ index, round, proofread, onChange, onRemove, showProblems }: Props) {
  const id = (key: string) => `round-${index}-${key}`;
  const nameProblem = showProblems && !round.name.trim() ? "Give this round a name." : null;
  const emptyProblem =
    showProblems && !plainText(`${round.description ?? ""} ${round.asked ?? ""}`)
      ? "Say what happened, or what was asked."
      : null;
  function remove() {
    // Auto-save makes a removal permanent, so typed text is not dropped on one click.
    if (roundHasContent(round) && !window.confirm(`Remove round ${index + 1} and what you wrote in it?`)) return;
    onRemove?.();
  }
  return (
    <fieldset className="space-y-3 rounded-lg border p-3">
      <legend className="px-1 text-sm font-medium">Round {index + 1}</legend>
      {onRemove ? (
        <div className="flex justify-end">
          <Button type="button" variant="outline" size="sm" onClick={remove} aria-label={`Remove round ${index + 1}`}>
            <Trash2 className={iconClass()} aria-hidden="true" />
            Remove round
          </Button>
        </div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <FieldLabel htmlFor={id("name")} required>
            Round name
          </FieldLabel>
          <Input
            id={id("name")}
            value={round.name}
            onChange={(e) => onChange({ name: e.target.value })}
            {...invalidProps(id("name"), nameProblem)}
          />
          <FieldProblem id={id("name")} message={nameProblem} />
        </div>
        <div className="space-y-1.5">
          <FieldLabel htmlFor={id("duration")}>Duration</FieldLabel>
          <Input
            id={id("duration")}
            value={round.duration ?? ""}
            onChange={(e) => onChange({ duration: e.target.value })}
            placeholder="e.g. 45 min"
          />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Fill in what happened or what was asked. Both is better.
      </p>
      {ROUND_FIELDS.map(({ key, label, hint, long }) => {
        const value = round[key] ?? "";
        const Field = long ? Textarea : Input;
        return (
          <div key={key} className="space-y-1.5">
            <Label htmlFor={id(key)}>
              <span>
                {label}
                {key === "description" || key === "asked" ? null : <Need />}
              </span>
            </Label>
            <Field
              id={id(key)}
              value={value}
              placeholder={hint}
              maxLength={long ? ROUND_TEXT_MAX : 120}
              {...(long ? { rows: 3 } : {})}
              onChange={(e: { target: { value: string } }) => onChange({ [key]: e.target.value })}
              {...(key === "description" ? invalidProps(id(key), emptyProblem) : {})}
            />
            {key === "description" ? <FieldProblem id={id(key)} message={emptyProblem} /> : null}
            {proofread && long ? (
              <ProofreadButton text={value} onAccept={(text) => onChange({ [key]: text })} />
            ) : null}
          </div>
        );
      })}
    </fieldset>
  );
}
