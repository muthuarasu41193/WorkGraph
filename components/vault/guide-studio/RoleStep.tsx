"use client";

import { ApplicationFields, ExperienceField } from "@/components/vault/guide-studio/FactFields";
import { FieldLabel, FieldProblem, invalidProps } from "@/components/vault/guide-studio/FieldMeta";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { VAULT_RESULTS, VAULT_RESULT_LABELS } from "@/lib/vault";
import type { PublishField, PublishProblem } from "@/lib/vault/required-fields";

type Props = {
  factsReady: boolean;
  role: string;
  setRole: (value: string) => void;
  level: string;
  setLevel: (value: string) => void;
  result: string;
  setResult: (value: string) => void;
  experienceYears: string;
  setExperienceYears: (value: string) => void;
  skillsText: string;
  setSkillsText: (value: string) => void;
  appliedVia: string;
  setAppliedVia: (value: string) => void;
  processWeeks: string;
  setProcessWeeks: (value: string) => void;
  rounds: string;
  setRounds: (value: string) => void;
  interviewRound: string;
  setInterviewRound: (value: string) => void;
  problems: PublishProblem[];
  problemFor: (field: PublishField) => string | undefined;
  touch: (field: PublishField) => void;
};

/** The role, the contributor's experience then, and how it ended. */
export function RoleStep(props: Props) {
  const {
    factsReady, role, setRole, level, setLevel, result, setResult, experienceYears, setExperienceYears,
    skillsText, setSkillsText, appliedVia, setAppliedVia, processWeeks, setProcessWeeks, rounds, setRounds,
    interviewRound, setInterviewRound, problems, problemFor, touch,
  } = props;
  return (
    <>
            <div className="space-y-1.5">
              <FieldLabel htmlFor="role" required>
                Job role
              </FieldLabel>
              <Input
                id="role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                onBlur={() => touch("role")}
                placeholder="e.g. Electrician, Staff nurse, Software engineer"
                {...invalidProps("role", problemFor("role"))}
              />
              <FieldProblem id="role" message={problemFor("role")} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <FieldLabel htmlFor="level">Level</FieldLabel>
                <Input id="level" value={level} onChange={(e) => setLevel(e.target.value)} placeholder="e.g. Apprentice, Senior, L4" />
              </div>
              <div className="space-y-1.5">
                <FieldLabel htmlFor="result" required>
                  Interview outcome (self-reported)
                </FieldLabel>
                <Select value={result} onValueChange={setResult}>
                  <SelectTrigger id="result" {...invalidProps("result", problemFor("result"))}>
                    <SelectValue placeholder="Select an outcome" />
                  </SelectTrigger>
                  <SelectContent>
                    {VAULT_RESULTS.map((r) => (
                      <SelectItem key={r} value={r}>
                        {VAULT_RESULT_LABELS[r]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldProblem id="result" message={problemFor("result")} />
                <p className="text-xs text-muted-foreground">
                  This outcome is self-reported and is not independently confirmed. Buyers will see
                  an &quot;Outcome self-reported&quot; evidence label when you select a value.
                </p>
              </div>
            </div>
            {factsReady ? (
              <ExperienceField
                value={experienceYears}
                onChange={setExperienceYears}
                onBlur={() => touch("experienceYears")}
                problem={problemFor("experienceYears")}
              />
            ) : null}
            <div className="space-y-1.5">
              <FieldLabel htmlFor="skills" required>
                Skills, separated by commas
              </FieldLabel>
              <Input
                id="skills"
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                onBlur={() => touch("skills")}
                placeholder="e.g. Welding, Patient care, SQL"
                {...invalidProps("skills", problemFor("skills"))}
              />
              <FieldProblem id="skills" message={problemFor("skills")} />
            </div>
            {factsReady ? (
              <ApplicationFields
                appliedVia={appliedVia}
                onAppliedVia={setAppliedVia}
                processWeeks={processWeeks}
                onProcessWeeks={setProcessWeeks}
                weeksProblem={problems.find((problem) => problem.field === "processWeeks")?.message}
              />
            ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <FieldLabel htmlFor="round-count">Total rounds</FieldLabel>
          <Input id="round-count" type="number" min={1} max={20} value={rounds} onChange={(e) => setRounds(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <FieldLabel htmlFor="interview-round">Primary round (for filters)</FieldLabel>
          <Input
            id="interview-round"
            value={interviewRound}
            onChange={(e) => setInterviewRound(e.target.value)}
            placeholder="e.g. Practical test, Panel, System design"
          />
        </div>
      </div>
    </>
  );
}
