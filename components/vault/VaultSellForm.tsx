"use client";

import { PageHeader } from "@/components/ui/page-header";
import { DEFAULT_GUIDE_PRICE_INR } from "@/lib/billing/inr";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronLeft, ChevronRight, Loader2, Save } from "lucide-react";
import { iconClass } from "@/lib/icon-styles";
import { ResourceLinksEditor, saveResourceLinks } from "@/components/vault/ResourceLinksEditor";
import type { ResourceLink } from "@/lib/vault/resources";
import VaultRichEditor from "@/components/vault/VaultRichEditor";
import { RoundFields } from "@/components/vault/guide-studio/RoundFields";
import {
  ApplicationFields,
  CityField,
  ExperienceField,
  InterviewModeField,
  InterviewMonthField,
  type MonthValue,
} from "@/components/vault/guide-studio/FactFields";
import { FieldLabel, FieldProblem, invalidProps, Need } from "@/components/vault/guide-studio/FieldMeta";
import { MissingList } from "@/components/vault/guide-studio/MissingList";
import { flushSync } from "react-dom";
import {
  cityProblem,
  isExperienceYears,
  isProcessWeeks,
  publishProblems,
  type GuideFacts,
  type InterviewMode,
  type AppliedVia,
  type PublishField,
  type PublishProblem,
} from "@/lib/vault/required-fields";
import { FreeSummary, GuideTypePicker, PriceField } from "@/components/vault/guide-studio/PriceAndPreview";
import { checkGuidePrice, PRICE_BANDS, type GuideType } from "@/lib/vault/price-bands";
import { plainText, summaryProblem } from "@/lib/vault/studio";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import {
  VAULT_DIFFICULTIES,
  VAULT_DIFFICULTY_LABELS,
  VAULT_RESULTS,
  VAULT_RESULT_LABELS,
  VAULT_SELL_STEPS,
  type VaultExperience,
  type VaultRound,
} from "@/lib/vault";
import {
  VAULT_ATTESTATION_COPY,
  VAULT_ATTESTATION_VERSION,
  VAULT_CONTRIBUTOR_GUIDANCE,
} from "@/lib/vault/attestation";
import { cn } from "@/lib/utils";
import { isBlankDraft, removeRoundAt } from "@/lib/vault/form-controls";
import type { ListingState } from "@/lib/vault/listing";
import { formatInr } from "@/lib/billing/inr";

type Props = {
  initialDraft: VaultExperience | null;
  initialResources?: ResourceLink[];
  /** "live" and "hidden" guides have been on sale: they change only on Save. */
  listing?: ListingState;
  /** `ready` is false until the studio columns exist in the database. */
  studio: { ready: boolean; guideType: GuideType; summary: string; proven: boolean; proofread: boolean; payoutsOpen: boolean };
  /** `ready` is false until the guide facts columns exist in the database. */
  facts: GuideFacts & { ready: boolean };
};

const AUTOSAVE_MS = 2000;

/** The step and the element each required field lives at. */
const FIELD_AT: Record<PublishField, { step: number; id: string }> = {
  company: { step: 0, id: "company" },
  interviewDate: { step: 0, id: "interview-month" },
  difficulty: { step: 0, id: "difficulty" },
  interviewMode: { step: 0, id: "interview-mode" },
  city: { step: 0, id: "city" },
  role: { step: 1, id: "role" },
  experienceYears: { step: 1, id: "experience-years" },
  result: { step: 1, id: "result" },
  skills: { step: 1, id: "skills" },
  processWeeks: { step: 1, id: "process-weeks" },
  rounds: { step: 2, id: "round-0-name" },
  summary: { step: 5, id: "free-summary" },
  price: { step: 5, id: "price" },
  agreement: { step: 5, id: "agreement" },
};

function parseMonth(date: string | null | undefined): MonthValue {
  const [year = "", month = ""] = (date ?? "").split("-");
  return { year, month };
}

/** A blank box clears the value; one that is not a number fails the range checks. */
function numberOrNull(value: string): number | null {
  return value.trim() ? Number(value) : null;
}

/** Older drafts hold editor HTML in the round description. */
function initialRounds(rounds: VaultRound[] | undefined): VaultRound[] {
  if (!rounds?.length) return [{ name: "Round 1", description: "", duration: "" }];
  return rounds.map((round) =>
    /^\s*<(p|h\d|ul|ol|blockquote|pre)\b/i.test(round.description)
      ? { ...round, description: plainText(round.description) }
      : round,
  );
}

export default function VaultSellForm({
  initialDraft,
  initialResources = [],
  listing = "draft",
  studio,
  facts,
}: Props) {
  const published = listing === "live" || listing === "hidden";
  const [resources, setResources] = useState<ResourceLink[]>(initialResources);
  const router = useRouter();
  /** Held in a ref so that two saves at once share one new draft. */
  const draftId = useRef<Promise<string> | null>(initialDraft ? Promise.resolve(initialDraft.id) : null);
  const [step, setStep] = useState(published ? 0 : (initialDraft?.draft_step ?? 0));
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [company, setCompany] = useState(initialDraft?.company ?? "");
  const [role, setRole] = useState(initialDraft?.role ?? "");
  const [level, setLevel] = useState(initialDraft?.level ?? "");
  const [interviewRound, setInterviewRound] = useState(initialDraft?.interview_round ?? "");
  const [skillsText, setSkillsText] = useState((initialDraft?.skills ?? []).join(", "));
  const [difficulty, setDifficulty] = useState(initialDraft?.difficulty ?? "");
  const [rounds, setRounds] = useState(String(initialDraft?.rounds ?? ""));
  const [result, setResult] = useState(initialDraft?.result ?? "");
  const [interviewMonth, setInterviewMonth] = useState(() => parseMonth(initialDraft?.interview_date));
  const interviewDate =
    interviewMonth.year && interviewMonth.month ? `${interviewMonth.year}-${interviewMonth.month}-01` : "";
  const [experienceYears, setExperienceYears] = useState(String(facts.experienceYears ?? ""));
  const [interviewMode, setInterviewMode] = useState<string>(facts.interviewMode ?? "");
  const [city, setCity] = useState(facts.city);
  const [appliedVia, setAppliedVia] = useState<string>(facts.appliedVia ?? "");
  const [processWeeks, setProcessWeeks] = useState(String(facts.processWeeks ?? ""));
  const [tried, setTried] = useState(false);
  const [touched, setTouched] = useState<ReadonlySet<PublishField>>(new Set());
  const [roundsData, setRoundsData] = useState<VaultRound[]>(() => initialRounds(initialDraft?.rounds_data));
  const [guideType, setGuideType] = useState<GuideType>(studio.guideType);
  const [summary, setSummary] = useState(studio.summary);
  const [questionsHtml, setQuestionsHtml] = useState(initialDraft?.questions_html ?? "");
  const [tipsHtml, setTipsHtml] = useState(initialDraft?.tips_html ?? "");
  const [priceInr, setPriceInr] = useState(String(initialDraft?.price_inr ?? DEFAULT_GUIDE_PRICE_INR));
  const [attestationAccepted, setAttestationAccepted] = useState(false);
  const price = priceInr.trim() ? Number(priceInr) : Number.NaN;
  const priceProblem = checkGuidePrice(price, guideType, studio.proven);

  function changeGuideType(next: GuideType) {
    setGuideType(next);
    if (checkGuidePrice(price, next, studio.proven)) setPriceInr(String(PRICE_BANDS[next].suggested));
  }

  const parseSkills = useCallback((): string[] => {
    return skillsText
      .split(/[,|\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 40);
  }, [skillsText]);

  const ensureDraft = useCallback((): Promise<string> => {
    if (draftId.current) return draftId.current;
    const created = (async () => {
      const res = await fetch("/api/vault/experiences", { method: "POST" });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error ?? "Failed to create draft");
      // A reload opens this draft again instead of starting another one.
      window.history.replaceState(null, "", `/interview-vault/sell?id=${data.experience.id}`);
      return data.experience.id as string;
    })();
    draftId.current = created;
    created.catch(() => {
      draftId.current = null;
    });
    return created;
  }, []);

  const savedFacts = useCallback(() => {
    const years = numberOrNull(experienceYears);
    const weeks = numberOrNull(processWeeks);
    return {
      interview_mode: (interviewMode || null) as InterviewMode | null,
      applied_via: (appliedVia || null) as AppliedVia | null,
      ...(cityProblem(city) ? {} : { city }),
      ...(years === null || isExperienceYears(years) ? { experience_years: years } : {}),
      ...(weeks === null || isProcessWeeks(weeks) ? { process_weeks: weeks } : {}),
    };
  }, [experienceYears, processWeeks, interviewMode, appliedVia, city]);

  const saveDraft = useCallback(async (): Promise<boolean> => {
    const texts = [company, role, level, skillsText, city, summary, questionsHtml, tipsHtml, interviewRound,
      difficulty, result, interviewDate, rounds, experienceYears, interviewMode, appliedVia, processWeeks];
    // Opening the page and typing nothing must not leave an empty draft behind.
    if (!draftId.current && isBlankDraft({ texts, rounds: roundsData })) return true;
    setSaving(true);
    try {
      const id = await ensureDraft();
      const res = await fetch(`/api/vault/experiences/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company,
          role,
          level: level || null,
          interview_round: interviewRound || roundsData[0]?.name || null,
          skills: parseSkills(),
          difficulty: difficulty || null,
          rounds: rounds ? Number(rounds) : null,
          result: result || null,
          interview_date: interviewDate || null,
          rounds_data: roundsData,
          questions_html: questionsHtml,
          tips_html: tipsHtml,
          // Values the server would refuse are left out, so the rest still saves.
          ...(facts.ready ? savedFacts() : {}),
          // The price and type of a guide that has been on sale stay as they are.
          ...(published || priceProblem
            ? {}
            : { price_inr: price, ...(studio.ready ? { guide_type: guideType } : {}) }),
          ...(studio.ready && !summaryProblem(summary) ? { preview_summary: summary } : {}),
          draft_step: step,
        }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error ?? "Save failed");
      setLastSaved(new Date());
      return true;
    } catch (err) {
      toast({
        title: published ? "Save failed" : "Auto-save failed",
        description: err instanceof Error ? err.message : "Could not save draft",
        variant: "error",
      });
      return false;
    } finally {
      setSaving(false);
    }
  }, [
    ensureDraft,
    company,
    role,
    level,
    interviewRound,
    parseSkills,
    difficulty,
    rounds,
    result,
    interviewDate,
    savedFacts,
    facts.ready,
    roundsData,
    questionsHtml,
    tipsHtml,
    price,
    priceProblem,
    guideType,
    summary,
    studio.ready,
    step,
    skillsText,
    city,
    experienceYears,
    interviewMode,
    appliedVia,
    processWeeks,
    published,
  ]);

  // What a published guide would save, to tell whether anything is waiting.
  const content = JSON.stringify([company, role, level, interviewRound, skillsText, difficulty, rounds, result,
    interviewDate, experienceYears, interviewMode, appliedVia, city, processWeeks, roundsData, summary,
    questionsHtml, tipsHtml, resources]);
  const [savedContent, setSavedContent] = useState(content);
  const unsaved = published && content !== savedContent;

  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  useEffect(() => {
    // Buyers read a published guide, so nothing goes out until Save is pressed.
    if (published) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      void saveDraft();
    }, AUTOSAVE_MS);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [saveDraft, published]);

  const problems = publishProblems(
    {
      guideType,
      company,
      role,
      interviewDate,
      result,
      difficulty,
      experienceYears: numberOrNull(experienceYears),
      interviewMode: (interviewMode || null) as InterviewMode | null,
      city,
      skills: parseSkills(),
      processWeeks: numberOrNull(processWeeks),
      summary,
      rounds: roundsData,
      priceProblem,
      agreed: attestationAccepted,
    },
    { studioReady: studio.ready, factsReady: facts.ready },
  );

  /** A problem is shown once the seller has left the field or asked to publish. */
  function problemFor(field: PublishField): string | undefined {
    if (!tried && !touched.has(field)) return undefined;
    return problems.find((problem) => problem.field === field)?.message;
  }

  function touch(field: PublishField) {
    setTouched((prev) => new Set(prev).add(field));
  }

  function jumpTo(problem: PublishProblem) {
    const target = FIELD_AT[problem.field];
    const round = problem.field === "rounds" ? /^Round (\d+)/.exec(problem.message)?.[1] : undefined;
    // Render the step first, so the field exists to be focused.
    flushSync(() => {
      setTried(true);
      setStep(target.step);
    });
    document.getElementById(round ? `round-${Number(round) - 1}-name` : target.id)?.focus();
  }

  /** What stops a save: everything publishing needs, apart from the price and the agreement. */
  const contentProblems = problems.filter((problem) => problem.field !== "price" && problem.field !== "agreement");

  async function saveLinks(id: string): Promise<boolean> {
    const problem = await saveResourceLinks(id, resources);
    if (problem) toast({ title: "Links not saved", description: problem, variant: "error" });
    return !problem;
  }

  async function saveChanges() {
    if (contentProblems.length > 0) {
      jumpTo(contentProblems[0]);
      toast({ title: "Not saved", description: contentProblems[0].message, variant: "error" });
      return;
    }
    const id = await ensureDraft();
    if (!(await saveDraft()) || !(await saveLinks(id))) return;
    setSavedContent(content);
    toast({ title: "Changes saved", variant: "success" });
  }

  async function publish() {
    setTried(true);
    // A guide going back on sale keeps the price it had.
    if (problems.some((problem) => !published || problem.field !== "price")) {
      toast({
        title: "Not ready to publish",
        description: "The list under the button shows what is still needed.",
        variant: "error",
      });
      return;
    }
    setSaving(true);
    try {
      const id = await ensureDraft();
      if (!(await saveDraft())) return;
      if (published && !(await saveLinks(id))) return;
      const res = await fetch(`/api/vault/experiences/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "published",
          attestation_accepted: true,
          attestation_version: VAULT_ATTESTATION_VERSION,
        }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error ?? "Publish failed");
      toast({ title: "Published!", description: "Your experience is live on the marketplace.", variant: "success" });
      router.push(`/interview-vault/${id}`);
    } catch (err) {
      toast({
        title: "Publish failed",
        description: err instanceof Error ? err.message : "Could not publish",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  function updateRound(index: number, patch: Partial<VaultRound>) {
    setRoundsData((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  }

  function addRound() {
    setRoundsData((prev) => [...prev, { name: `Round ${prev.length + 1}`, description: "", duration: "" }]);
  }

  return (
    <div className="space-y-6">
      <div>
        <PageHeader
          title={published ? "Edit your guide" : "Sell your experience"}
          description={
            listing === "live"
              ? "This guide is on sale. Buyers see your changes once you save them."
              : listing === "hidden"
                ? "This guide is hidden from sale. People who bought it still read it, and see your saved changes."
                : "Share your interview playbook and earn when others unlock it. Drafts auto-save every few seconds."
          }
        />
        <p className="mt-2 text-sm text-muted-foreground" role="note">
          Publish only firsthand, original, non-confidential content from interviews you personally
          attended. Do not include private contact details, confidential questions you are not allowed
          to share, or material copied from other platforms. Guides without independently reviewed
          evidence are labeled &quot;Not independently verified&quot; and can still be published under
          existing seller rules.
        </p>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
          {VAULT_CONTRIBUTOR_GUIDANCE.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
          {saving ? (
            <>
              <Loader2 className={iconClass("inline", "animate-spin")} /> Saving…
            </>
          ) : lastSaved ? (
            <>
              <Save className={iconClass()} /> Saved {lastSaved.toLocaleTimeString()}
            </>
          ) : published ? (
            unsaved ? "You have unsaved changes" : "No unsaved changes"
          ) : (
            "Draft will auto-save as you type"
          )}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {published
            ? "Fields marked required must stay filled in."
            : "Fields marked required are needed to publish. A draft saves without them."}
        </p>
      </div>

      <ol className="flex flex-wrap gap-2" aria-label="Form steps">
        {VAULT_SELL_STEPS.map((s) => {
          const done = step > s.id && !problems.some((problem) => FIELD_AT[problem.field].step === s.id);
          return (
          <li key={s.id}>
            <button
              type="button"
              onClick={() => setStep(s.id)}
              className={cn(
                "flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-xs font-medium transition-colors focus-visible:outline-2",
                step === s.id ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted",
                done && "border-positive/50 text-positive ",
              )}
            >
              {done ? <Check className={iconClass()} /> : null}
              {s.label}
            </button>
          </li>
          );
        })}
      </ol>

      <Card>
        <CardHeader>
          <CardTitle>{VAULT_SELL_STEPS[step]?.label}</CardTitle>
          <CardDescription>
            {step === 0 && "Where, when and how the interview happened."}
            {step === 1 && "The role, your experience then, and how it ended."}
            {step === 2 && "Describe each round of the process."}
            {step === 3 && "Any other questions, tasks or tests, in your own words."}
            {step === 4 && "How you would prepare if you did it again, and what helped."}
            {step === 5 && "Choose what buyers see for free, then set your price."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {step === 0 ? (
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
              {facts.ready ? (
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
          ) : null}

          {step === 1 ? (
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
              {facts.ready ? (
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
              {facts.ready ? (
                <ApplicationFields
                  appliedVia={appliedVia}
                  onAppliedVia={setAppliedVia}
                  processWeeks={processWeeks}
                  onProcessWeeks={setProcessWeeks}
                  weeksProblem={problems.find((problem) => problem.field === "processWeeks")?.message}
                />
              ) : null}
            </>
          ) : null}

          {step === 2 ? (
            <>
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
              <FieldProblem id="rounds" message={problemFor("rounds")} />
              {roundsData.map((round, i) => (
                <RoundFields
                  // Remounted when the list changes, so no field state moves to another round.
                  key={`${roundsData.length}-${i}`}
                  index={i}
                  round={round}
                  proofread={studio.proofread}
                  showProblems={tried}
                  onChange={(patch) => updateRound(i, patch)}
                  onRemove={
                    roundsData.length > 1
                      ? () => setRoundsData((prev) => removeRoundAt(prev, i))
                      : undefined
                  }
                />
              ))}
              <Button type="button" variant="outline" onClick={addRound}>
                Add round
              </Button>
            </>
          ) : null}

          {step === 3 || step === 4 ? (
            <p className="text-sm">
              This step
              <Need />
            </p>
          ) : null}

          {step === 3 ? (
            <VaultRichEditor
              value={questionsHtml}
              onChange={setQuestionsHtml}
              placeholder="List the questions, tasks or practical tests you were given…"
              minHeight="240px"
            />
          ) : null}

          {step === 4 ? (
            <>
              <VaultRichEditor
                value={tipsHtml}
                onChange={setTipsHtml}
                placeholder="What would you do differently? Resources that helped? Insider tips?"
                minHeight="240px"
              />
              <ResourceLinksEditor
                links={resources}
                onChange={setResources}
                ensureDraft={ensureDraft}
                saveAsYouGo={!published}
              />
            </>
          ) : null}

          {step === 5 ? (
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
              <MissingList problems={published ? problems.filter((p) => p.field !== "price") : problems} onJump={jumpTo} />
              </>
              )}
            </>
          ) : null}
        </CardContent>
      </Card>

      {published ? (
        <Button type="button" className="w-full" onClick={() => void saveChanges()} disabled={saving || !unsaved}>
          Save changes
        </Button>
      ) : null}
      {listing === "hidden" && step < VAULT_SELL_STEPS.length - 1 ? (
        // The agreement and the sale button are on the last step.
        <Button type="button" variant="outline" className="w-full" onClick={() => setStep(VAULT_SELL_STEPS.length - 1)}>
          Put back on sale
        </Button>
      ) : null}

      <div className="flex justify-between">
        <Button type="button" variant="outline" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>
          <ChevronLeft className={iconClass()} />
          Back
        </Button>
        {step < VAULT_SELL_STEPS.length - 1 ? (
          <Button type="button" onClick={() => setStep((s) => s + 1)}>
            Next
            <ChevronRight className={iconClass()} />
          </Button>
        ) : null}
      </div>
    </div>
  );
}
