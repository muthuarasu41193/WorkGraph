"use client";

import { PageHeader } from "@/components/ui/page-header";
import { DEFAULT_GUIDE_PRICE_INR } from "@/lib/billing/inr";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Loader2, Plus, Save } from "lucide-react";
import { iconClass } from "@/lib/icon-styles";
import { ResourceLinksEditor, saveResourceLinks } from "@/components/vault/ResourceLinksEditor";
import type { ResourceLink } from "@/lib/vault/resources";
import VaultRichEditor from "@/components/vault/VaultRichEditor";
import { CompanyStep } from "@/components/vault/guide-studio/CompanyStep";
import type { MonthValue } from "@/components/vault/guide-studio/FactFields";
import { FieldProblem, Need } from "@/components/vault/guide-studio/FieldMeta";
import { PublishStep } from "@/components/vault/guide-studio/PublishStep";
import { RoleStep } from "@/components/vault/guide-studio/RoleStep";
import { RoundFields } from "@/components/vault/guide-studio/RoundFields";
import { CompletenessSummary, GoodGuideTips, StepList } from "@/components/vault/guide-studio/WizardNav";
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
import { checkGuidePrice, PRICE_BANDS, type GuideType } from "@/lib/vault/price-bands";
import { plainText, roundsProblem, summaryProblem } from "@/lib/vault/studio";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import { type VaultExperience, type VaultRound } from "@/lib/vault";
import { VAULT_ATTESTATION_VERSION, VAULT_CONTRIBUTOR_GUIDANCE } from "@/lib/vault/attestation";
import { isBlankDraft, removeRoundAt } from "@/lib/vault/form-controls";
import type { ListingState } from "@/lib/vault/listing";
import { MAX_ROUNDS } from "@/lib/vault/rounds";
import {
  buildSteps,
  requiredProgress,
  stepFromStored,
  stepOf,
  storedStep,
  type SectionKey,
  type WizardStep,
} from "@/lib/vault/wizard";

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

/** The section and the element each required field lives at. Rounds carry their own. */
const FIELD_AT: Record<PublishField, { section: SectionKey; id: string }> = {
  company: { section: "company", id: "company" },
  interviewDate: { section: "company", id: "interview-month" },
  difficulty: { section: "company", id: "difficulty" },
  interviewMode: { section: "company", id: "interview-mode" },
  city: { section: "company", id: "city" },
  role: { section: "role", id: "role" },
  experienceYears: { section: "role", id: "experience-years" },
  result: { section: "role", id: "result" },
  skills: { section: "role", id: "skills" },
  processWeeks: { section: "role", id: "process-weeks" },
  rounds: { section: "round", id: "round-0-name" },
  summary: { section: "publish", id: "free-summary" },
  price: { section: "publish", id: "price" },
  agreement: { section: "publish", id: "agreement" },
};

const SECTION_HELP: Record<SectionKey, string> = {
  company: "Where, when and how the interview happened.",
  role: "The role, your experience then, and how it ended.",
  round: "What happened in this round and what you were asked.",
  more: "Anything asked that does not belong to a round, in your own words.",
  prep: "How you would prepare if you did it again, and what helped.",
  publish: "Choose what buyers see for free, then set your price.",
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
  const [position, setStep] = useState(() =>
    published ? 0 : stepFromStored(initialDraft?.draft_step ?? 0, initialRounds(initialDraft?.rounds_data).length),
  );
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
  const steps = buildSteps(roundsData.length);
  const step = Math.min(position, steps.length - 1);
  const current = steps[step]!;
  const draftStep = storedStep(current);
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
          draft_step: draftStep,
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
    draftStep,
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

  function stepFor(problem: PublishProblem): number {
    return stepOf(steps, FIELD_AT[problem.field].section, problem.round ?? 0);
  }

  function jumpTo(problem: PublishProblem) {
    // Render the step first, so the field exists to be focused.
    flushSync(() => {
      setTried(true);
      setStep(stepFor(problem));
    });
    document.getElementById(problem.at ?? FIELD_AT[problem.field].id)?.focus();
  }

  // A guide that has been on sale keeps its price, and a live one has been agreed to.
  const asksPrice = !published;
  const asksAgreement = listing !== "live";
  const shown = problems.filter(
    (problem) => (asksPrice || problem.field !== "price") && (asksAgreement || problem.field !== "agreement"),
  );
  const progress = requiredProgress(shown, roundsData, {
    factsReady: facts.ready,
    studioReady: studio.ready,
    price: asksPrice,
    agreement: asksAgreement,
  });
  const limitProblem = roundsProblem(roundsData);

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
    setStep(stepOf(buildSteps(roundsData.length + 1), "round", roundsData.length));
  }

  function removeRound(index: number) {
    setRoundsData((prev) => removeRoundAt(prev, index));
    const left = roundsData.length - 1;
    setStep(stepOf(buildSteps(left), "round", Math.min(index, left - 1)));
  }

  function isDone(item: WizardStep, index: number) {
    return index < step && !shown.some((problem) => stepFor(problem) === index);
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

      <CompletenessSummary progress={progress} problems={shown} onJump={jumpTo} showList={current.key !== "publish" || listing === "live"} />
      <GoodGuideTips />

      <StepList steps={steps} current={step} isDone={isDone} onSelect={setStep} />

      <Card>
        <CardHeader>
          <CardTitle>{current.label}</CardTitle>
          <CardDescription>{SECTION_HELP[current.key]}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {current.key === "company" ? (
            <CompanyStep
              studio={studio}
              published={published}
              factsReady={facts.ready}
              guideType={guideType}
              changeGuideType={changeGuideType}
              company={company}
              setCompany={setCompany}
              difficulty={difficulty}
              setDifficulty={setDifficulty}
              interviewMonth={interviewMonth}
              setInterviewMonth={setInterviewMonth}
              interviewMode={interviewMode}
              setInterviewMode={setInterviewMode}
              city={city}
              setCity={setCity}
              problemFor={problemFor}
              touch={touch}
            />
          ) : null}

          {current.key === "role" ? (
            <RoleStep
              factsReady={facts.ready}
              role={role}
              setRole={setRole}
              level={level}
              setLevel={setLevel}
              result={result}
              setResult={setResult}
              experienceYears={experienceYears}
              setExperienceYears={setExperienceYears}
              skillsText={skillsText}
              setSkillsText={setSkillsText}
              appliedVia={appliedVia}
              setAppliedVia={setAppliedVia}
              processWeeks={processWeeks}
              setProcessWeeks={setProcessWeeks}
              rounds={rounds}
              setRounds={setRounds}
              interviewRound={interviewRound}
              setInterviewRound={setInterviewRound}
              problems={problems}
              problemFor={problemFor}
              touch={touch}
            />
          ) : null}

          {current.key === "round" ? (
            <>
              <FieldProblem
                id="rounds"
                message={tried ? shown.find((p) => p.field === "rounds" && !/^Round \d/.test(p.message))?.message : undefined}
              />
              <FieldProblem id="rounds-limit" message={limitProblem} />
              <RoundFields
                // Remounted when the list changes, so no field state moves to another round.
                key={`${roundsData.length}-${current.round}`}
                index={current.round!}
                round={roundsData[current.round!]!}
                proofread={studio.proofread}
                showProblems={tried}
                onChange={(patch) => updateRound(current.round!, patch)}
                onRemove={roundsData.length > 1 ? () => removeRound(current.round!) : undefined}
              />
              <Button type="button" variant="outline" onClick={addRound} disabled={roundsData.length >= MAX_ROUNDS}>
                <Plus className={iconClass()} aria-hidden="true" />
                Add another round
              </Button>
            </>
          ) : null}

          {current.key === "more" || current.key === "prep" ? (
            <p className="text-sm">
              This step
              <Need />
            </p>
          ) : null}

          {current.key === "more" ? (
            <VaultRichEditor
              value={questionsHtml}
              onChange={setQuestionsHtml}
              placeholder="Other questions, tasks or practical tests you were given…"
              minHeight="240px"
            />
          ) : null}

          {current.key === "prep" ? (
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

          {current.key === "publish" ? (
            <PublishStep
              studio={studio}
              listing={listing}
              published={published}
              saving={saving}
              summary={summary}
              setSummary={setSummary}
              roundsData={roundsData}
              price={price}
              priceInr={priceInr}
              setPriceInr={setPriceInr}
              guideType={guideType}
              priceProblem={priceProblem}
              attestationAccepted={attestationAccepted}
              setAttestationAccepted={setAttestationAccepted}
              publish={publish}
              problems={shown}
              problemFor={problemFor}
              jumpTo={jumpTo}
            />
          ) : null}
        </CardContent>
      </Card>

      {published ? (
        <Button type="button" className="w-full" onClick={() => void saveChanges()} disabled={saving || !unsaved}>
          Save changes
        </Button>
      ) : null}
      {listing === "hidden" && current.key !== "publish" ? (
        // The agreement and the sale button are on the last step.
        <Button type="button" variant="outline" className="w-full" onClick={() => setStep(steps.length - 1)}>
          Put back on sale
        </Button>
      ) : null}

      <div className="flex justify-between">
        <Button type="button" variant="outline" disabled={step === 0} onClick={() => setStep(step - 1)}>
          <ChevronLeft className={iconClass()} />
          Back
        </Button>
        {step < steps.length - 1 ? (
          <Button type="button" onClick={() => setStep(step + 1)}>
            Next
            <ChevronRight className={iconClass()} />
          </Button>
        ) : null}
      </div>
    </div>
  );
}
