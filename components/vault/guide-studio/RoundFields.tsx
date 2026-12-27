"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { FieldLabel, FieldProblem, invalidProps } from "@/components/vault/guide-studio/FieldMeta";
import { ProofreadButton } from "@/components/vault/guide-studio/ProofreadButton";
import { QuestionList } from "@/components/vault/guide-studio/QuestionList";
import { TagsField } from "@/components/vault/guide-studio/TagsField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FOCUS_RING } from "@/lib/focus-ring";
import { iconClass } from "@/lib/icon-styles";
import { cn } from "@/lib/utils";
import { VAULT_DIFFICULTIES, VAULT_DIFFICULTY_LABELS, type VaultDifficulty, type VaultRound } from "@/lib/vault";
import { roundHasContent } from "@/lib/vault/form-controls";
import { ROUND_LABEL_MAX } from "@/lib/vault/rounds";
import { plainText, ROUND_TEXT_MAX, roundIsFilled } from "@/lib/vault/studio";

type Props = {
  index: number;
  round: VaultRound;
  proofread: boolean;
  onChange: (patch: Partial<VaultRound>) => void;
  onRemove?: () => void;
  /** Set once the seller has tried to publish. */
  showProblems: boolean;
};

type TextKey = "description" | "asked" | "answered" | "mistakes" | "advice" | "tips";
const NOT_SET = "none";

/** One round: what happened, its questions, and the optional details. */
export function RoundFields({ index, round, proofread, onChange, onRemove, showProblems }: Props) {
  const id = (key: string) => `round-${index}-${key}`;
  const nameProblem = showProblems && !round.name.trim() ? "Give this round a name." : null;
  const emptyProblem = showProblems && !roundIsFilled(round) ? "Say what happened, or add a question." : null;
  // Round wide boxes from the earlier form stay for drafts that used them.
  const [earlier] = useState(() => ({
    asked: Boolean(plainText(round.asked ?? "")),
    answered: Boolean(plainText(round.answered ?? "")),
  }));
  const [detailsOpen] = useState(() =>
    Boolean(
      round.when || round.format || round.difficulty || round.topics?.length || round.skills?.length ||
        round.advice || round.tips || round.mistakes,
    ),
  );

  function remove() {
    // Auto-save makes a removal permanent, so typed text is not dropped on one click.
    if (roundHasContent(round) && !window.confirm(`Remove round ${index + 1} and what you wrote in it?`)) return;
    onRemove?.();
  }

  function longField(key: TextKey, label: string, hint: string, problem?: string | null) {
    const value = round[key] ?? "";
    return (
      <div className="space-y-1.5">
        <FieldLabel htmlFor={id(key)}>{label}</FieldLabel>
        <Textarea
          id={id(key)}
          rows={3}
          value={value}
          placeholder={hint}
          maxLength={ROUND_TEXT_MAX}
          onChange={(e) => onChange({ [key]: e.target.value })}
          {...invalidProps(id(key), problem)}
        />
        <FieldProblem id={id(key)} message={problem} />
        {proofread ? <ProofreadButton text={value} onAccept={(text) => onChange({ [key]: text })} /> : null}
      </div>
    );
  }

  function shortField(key: "duration" | "when" | "format", label: string, hint: string) {
    return (
      <div className="space-y-1.5">
        <FieldLabel htmlFor={id(key)}>{label}</FieldLabel>
        <Input
          id={id(key)}
          value={round[key] ?? ""}
          maxLength={ROUND_LABEL_MAX}
          placeholder={hint}
          onChange={(e) => onChange({ [key]: e.target.value })}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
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
            maxLength={ROUND_LABEL_MAX}
            onChange={(e) => onChange({ name: e.target.value })}
            {...invalidProps(id("name"), nameProblem)}
          />
          <FieldProblem id={id("name")} message={nameProblem} />
        </div>
        {shortField("duration", "Duration", "e.g. 45 min")}
      </div>
      {longField("description", "What happened", "Format, who was there, how it went", emptyProblem)}
      {earlier.asked ? longField("asked", "What was asked", "In your own words") : null}
      {earlier.answered ? longField("answered", "How I answered this round", "What you said or did") : null}
      <QuestionList
        questions={round.questions ?? []}
        proofread={proofread}
        showProblems={showProblems}
        onChange={(questions) => onChange({ questions })}
      />
      <details className="border-t pt-2" open={detailsOpen || undefined}>
        <summary className={cn("flex min-h-11 cursor-pointer items-center text-sm text-brand", FOCUS_RING)}>
          More about this round (optional)
        </summary>
        <div className="space-y-3 pt-2">
          <div className="grid gap-3 sm:grid-cols-2">
            {shortField("when", "When", "e.g. Week 1, two days after the call")}
            {shortField("format", "Format", "e.g. Video call, Take-home")}
            <div className="space-y-1.5">
              <FieldLabel htmlFor={id("difficulty")}>Difficulty</FieldLabel>
              <Select
                value={round.difficulty ?? ""}
                onValueChange={(value) =>
                  onChange({ difficulty: value === NOT_SET ? undefined : (value as VaultDifficulty) })
                }
              >
                <SelectTrigger id={id("difficulty")}>
                  <SelectValue placeholder="Not set" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NOT_SET}>Not set</SelectItem>
                  {VAULT_DIFFICULTIES.map((value) => (
                    <SelectItem key={value} value={value}>
                      {VAULT_DIFFICULTY_LABELS[value]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <TagsField
            id={id("topics")}
            label="Topics covered"
            value={round.topics}
            placeholder="e.g. Safety checks, SQL joins"
            onChange={(topics) => onChange({ topics })}
          />
          <TagsField
            id={id("skills")}
            label="Skills evaluated"
            value={round.skills}
            placeholder="e.g. Communication, Fault finding"
            onChange={(skills) => onChange({ skills })}
          />
          {longField("advice", "How to prepare", "What you would tell someone before this round")}
          {longField("mistakes", "Mistakes", "What you would do differently")}
          {longField("tips", "Tips", "Anything else that helps")}
        </div>
      </details>
    </div>
  );
}
