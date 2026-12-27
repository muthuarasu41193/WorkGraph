"use client";

import {
  CityField,
  InterviewModeField,
  InterviewMonthField,
  type MonthValue,
} from "@/components/vault/guide-studio/FactFields";
import { FieldLabel, FieldProblem, invalidProps } from "@/components/vault/guide-studio/FieldMeta";
import { GuideTypePicker } from "@/components/vault/guide-studio/PriceAndPreview";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { VAULT_DIFFICULTIES, VAULT_DIFFICULTY_LABELS } from "@/lib/vault";
import type { GuideType } from "@/lib/vault/price-bands";
import { cityProblem, type PublishField } from "@/lib/vault/required-fields";

type Props = {
  studio: { ready: boolean; proven: boolean };
  published: boolean;
  factsReady: boolean;
  guideType: GuideType;
  changeGuideType: (type: GuideType) => void;
  company: string;
  setCompany: (value: string) => void;
  difficulty: string;
  setDifficulty: (value: string) => void;
  interviewMonth: MonthValue;
  setInterviewMonth: (value: MonthValue) => void;
  interviewMode: string;
  setInterviewMode: (value: string) => void;
  city: string;
  setCity: (value: string) => void;
  problemFor: (field: PublishField) => string | undefined;
  touch: (field: PublishField) => void;
};

/** Where and when the interview happened. */
export function CompanyStep(props: Props) {
  const {
    studio, published, factsReady, guideType, changeGuideType, company, setCompany, difficulty, setDifficulty,
    interviewMonth, setInterviewMonth, interviewMode, setInterviewMode, city, setCity, problemFor, touch,
  } = props;
  return (
    <>
            {studio.ready && !published ? (
              <GuideTypePicker value={guideType} proven={studio.proven} onChange={changeGuideType} />
            ) : null}
            <div className="space-y-1.5">
              <FieldLabel htmlFor="company" required>
                Company
              </FieldLabel>
              <Input
                id="company"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                onBlur={() => touch("company")}
                placeholder="e.g. Northwind Fabrication, St Mary's Hospital"
                {...invalidProps("company", problemFor("company"))}
              />
              <FieldProblem id="company" message={problemFor("company")} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <FieldLabel htmlFor="difficulty" required>
                  Difficulty
                </FieldLabel>
                <Select value={difficulty} onValueChange={setDifficulty}>
                  <SelectTrigger id="difficulty" {...invalidProps("difficulty", problemFor("difficulty"))}>
                    <SelectValue placeholder="Select" />
                  </SelectTrigger>
                  <SelectContent>
                    {VAULT_DIFFICULTIES.map((d) => (
                      <SelectItem key={d} value={d}>
                        {VAULT_DIFFICULTY_LABELS[d]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldProblem id="difficulty" message={problemFor("difficulty")} />
              </div>
              <InterviewMonthField
                value={interviewMonth}
                onChange={setInterviewMonth}
                problem={problemFor("interviewDate")}
              />
            </div>
            {factsReady ? (
              <>
                <InterviewModeField
                  value={interviewMode}
                  onChange={setInterviewMode}
                  problem={problemFor("interviewMode")}
                />
                <CityField
                  value={city}
                  onChange={setCity}
                  onBlur={() => touch("city")}
                  problem={cityProblem(city) ?? problemFor("city")}
                />
              </>
            ) : null}
    </>
  );
}
