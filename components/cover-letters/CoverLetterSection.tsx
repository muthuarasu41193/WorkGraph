"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Sparkles } from "lucide-react";
import { apiErrorMessage, readApiJson, withSupabaseAuthHeaders } from "@/lib/api-fetch";
import {
  defaultHeader,
  parseHeader,
  parseTemplateId,
  type Contact,
  type LetterDocument,
} from "@/lib/cover-letters/document";
import { coverLetterLimitNotice, parseCoverLetterLimitPayload } from "@/lib/subscription/limit-notice";
import { PASS_UPGRADE_LABEL, upgradeHrefFromPayload } from "@/lib/subscription/upgrade";
import { MAX_RESUME_UPLOAD_BYTES, MAX_RESUME_UPLOAD_LABEL } from "@/lib/upload-limits";
import { LIMITS } from "@/lib/validation/primitives";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Text } from "@/components/ui/text";
import { LetterEditor } from "./LetterEditor";
import SavedCoverLetterCard, { type OpenedLetter } from "./SavedCoverLetterCard";

const JOB_DESCRIPTION_MAX = 2000;
const DISCARD_WARNING = "Your letter has unsaved changes. Replace it?";

type SavedLetterSummary = {
  id: string;
  job_title: string;
  company: string;
  created_at: string;
};

type Props = {
  hasResume: boolean;
  /** Sender details from the profile, used when the saved resume writes the letter. */
  contact: Partial<Contact>;
};

type Current = {
  /** Changes whenever another letter takes the editor, so a late reply cannot land on it. */
  key: number;
  doc: LetterDocument;
  jobTitle: string;
  company: string;
  jobDescription: string;
  savedId: string | null;
  /** The document as last saved, or null if never saved. */
  savedSnapshot: string | null;
};

export function CoverLetterSection({ hasResume, contact }: Props) {
  const [jobTitle, setJobTitle] = useState("");
  const [company, setCompany] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [useUpload, setUseUpload] = useState(!hasResume);
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [current, setCurrent] = useState<Current | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [listLoading, setListLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [upgradeHref, setUpgradeHref] = useState<string | null>(null);
  const [limitNotice, setLimitNotice] = useState<{ limit: number; resetsAt: string } | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [savedLetters, setSavedLetters] = useState<SavedLetterSummary[]>([]);
  const editorRef = useRef<HTMLDivElement>(null);
  const nextKey = useRef(0);
  // Read by replies that arrive after the render they started in.
  const dirtyRef = useRef(false);

  const dirty = current !== null && JSON.stringify(current.doc) !== current.savedSnapshot;

  useEffect(() => {
    dirtyRef.current = dirty;
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const loadSaved = useCallback(async () => {
    setListError(null);
    try {
      const headers = await withSupabaseAuthHeaders();
      const res = await fetch("/api/cover-letters/list", { headers });
      const data = (await readApiJson(res)) as { letters?: SavedLetterSummary[] };
      if (!res.ok) {
        setListError(apiErrorMessage(data) ?? "Could not load your cover letters.");
        return;
      }
      setSavedLetters(Array.isArray(data.letters) ? data.letters : []);
    } catch (err) {
      setListError(err instanceof Error ? err.message : "Could not load your cover letters.");
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state comes from the browser or a fetch, so it is set after mount
    void loadSaved();
  }, [loadSaved]);

  // "Write a cover letter" on a job arrives with ?job=; the form starts from that posting.
  const fromJob = useSearchParams().get("job");
  useEffect(() => {
    if (!fromJob) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const res = await fetch(`/api/jobs/description?id=${encodeURIComponent(fromJob)}`, { signal: controller.signal });
        const data = (await res.json()) as { ok?: boolean; title?: string; company?: string; description?: string };
        if (!res.ok || !data.ok) throw new Error("not loaded");
        // Whatever the person has already typed stays.
        setJobTitle((current) => current || (data.title ?? "").slice(0, LIMITS.jobTitle));
        setCompany((current) => current || (data.company ?? "").slice(0, LIMITS.company));
        setJobDescription((current) => current || (data.description ?? "").slice(0, JOB_DESCRIPTION_MAX));
      } catch {
        if (!controller.signal.aborted) setError("That job could not be loaded. Paste its details below.");
      }
    })();
    return () => controller.abort();
  }, [fromJob]);

  const canGenerate =
    (useUpload ? resumeFile !== null : hasResume) &&
    jobTitle.trim().length > 0 &&
    company.trim().length > 0 &&
    jobDescription.trim().length > 0 &&
    !generating;

  function chooseFile(file: File | null) {
    if (file && file.size > MAX_RESUME_UPLOAD_BYTES) {
      setError(`File is too large. Maximum size is ${MAX_RESUME_UPLOAD_LABEL}.`);
      setResumeFile(null);
      return;
    }
    setError(null);
    setResumeFile(file);
  }

  async function requestLetter(): Promise<Response> {
    const fields = {
      jobTitle: jobTitle.trim(),
      company: company.trim(),
      jobDescription: jobDescription.trim(),
    };
    if (useUpload && resumeFile) {
      const body = new FormData();
      Object.entries(fields).forEach(([key, value]) => body.append(key, value));
      body.append("resume", resumeFile);
      // No Content-Type: the browser adds the multipart boundary itself.
      return fetch("/api/cover-letters/generate", { method: "POST", headers: await withSupabaseAuthHeaders(), body });
    }
    const headers = await withSupabaseAuthHeaders({ "Content-Type": "application/json" });
    return fetch("/api/cover-letters/generate", { method: "POST", headers, body: JSON.stringify(fields) });
  }

  async function generate() {
    if (dirty && !window.confirm(DISCARD_WARNING)) return;
    setGenerating(true);
    setError(null);
    setUpgradeHref(null);
    setLimitNotice(null);
    setWarnings([]);
    try {
      const res = await requestLetter();
      const data = (await readApiJson(res)) as { letter?: string; warnings?: unknown; contact?: Partial<Contact> };
      if (res.status === 402) {
        const notice = parseCoverLetterLimitPayload(data);
        if (notice) {
          setLimitNotice(notice);
          setUpgradeHref(upgradeHrefFromPayload(data));
          return;
        }
      }
      if (!res.ok || typeof data.letter !== "string" || !data.letter.trim()) {
        setError(apiErrorMessage(data) ?? "Could not generate a cover letter.");
        return;
      }
      const letter = data.letter;
      const header = defaultHeader(data.contact ?? contact, company, new Date());
      const key = ++nextKey.current;
      setCurrent((previous) => ({
        key,
        doc: {
          templateId: previous?.doc.templateId ?? "plain",
          header: { ...header, ink: previous?.doc.header.ink ?? header.ink },
          body: letter,
        },
        jobTitle: jobTitle.trim(),
        company: company.trim(),
        jobDescription: jobDescription.trim(),
        savedId: null,
        savedSnapshot: null,
      }));
      setWarnings(
        Array.isArray(data.warnings)
          ? data.warnings.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
          : [],
      );
      showEditor();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate a cover letter.");
    } finally {
      setGenerating(false);
    }
  }

  function showEditor() {
    requestAnimationFrame(() => editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  function openSaved(opened: OpenedLetter) {
    if (dirtyRef.current && !window.confirm(DISCARD_WARNING)) return;
    const doc: LetterDocument = {
      templateId: parseTemplateId(opened.templateId),
      header: parseHeader(opened.header, defaultHeader(contact, opened.company, new Date(opened.createdAt))),
      body: opened.letter,
    };
    setCurrent({
      key: ++nextKey.current,
      doc,
      jobTitle: opened.jobTitle,
      company: opened.company,
      jobDescription: "",
      savedId: opened.id,
      savedSnapshot: JSON.stringify(doc),
    });
    setWarnings([]);
    setError(null);
    showEditor();
  }

  async function saveLetter() {
    if (!current?.doc.body.trim()) return;
    setSaving(true);
    setError(null);
    const { doc, savedId, key } = current;
    try {
      const headers = await withSupabaseAuthHeaders({ "Content-Type": "application/json" });
      const fields = { letter: doc.body, templateId: doc.templateId, header: doc.header };
      const res = savedId
        ? await fetch(`/api/cover-letters/${savedId}`, { method: "PATCH", headers, body: JSON.stringify(fields) })
        : await fetch("/api/cover-letters/save", {
            method: "POST",
            headers,
            body: JSON.stringify({
              ...fields,
              jobTitle: current.jobTitle,
              company: current.company,
              jobDescription: current.jobDescription || undefined,
            }),
          });
      const data = (await readApiJson(res)) as { id?: string; detailsSaved?: boolean };
      const id = savedId ?? data.id;
      if (!res.ok || typeof id !== "string") {
        setError(apiErrorMessage(data) ?? "Could not save your cover letter.");
        return;
      }
      setCurrent((latest) =>
        latest?.key === key ? { ...latest, savedId: id, savedSnapshot: JSON.stringify(doc) } : latest,
      );
      toast(
        data.detailsSaved === false
          ? { title: "Saved the text only", description: "The template and your details were not kept." }
          : { title: "Cover letter saved", variant: "success" },
      );
      void loadSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your cover letter.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-8" aria-label="Cover letter builder">
      <Card className="wg-dash-section-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Sparkles className="h-5 w-5 text-primary" />
            Generate a cover letter
          </CardTitle>
          <CardDescription>
            Add the role and paste the job description. WorkGraph writes a 3–4 paragraph draft in your voice.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Resume to write from</legend>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="cl-resume-source"
                checked={!useUpload}
                disabled={!hasResume || generating}
                onChange={() => setUseUpload(false)}
              />
              Your saved resume
              {hasResume ? null : <span className="text-muted-foreground">(none yet)</span>}
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="cl-resume-source"
                checked={useUpload}
                disabled={generating}
                onChange={() => setUseUpload(true)}
              />
              Upload a different one
            </label>
            {useUpload ? (
              <div className="space-y-1">
                <Input
                  aria-label="Resume file"
                  type="file"
                  accept=".pdf,.docx"
                  disabled={generating}
                  onChange={(event) => chooseFile(event.target.files?.[0] ?? null)}
                />
                <p className="text-xs text-muted-foreground">
                  PDF or Word, up to {MAX_RESUME_UPLOAD_LABEL}. Used for this letter only; your profile is not changed.
                </p>
              </div>
            ) : null}
          </fieldset>
          <Text role="body-small" className="text-muted-foreground">
            Written only from your resume. Review before sending.
          </Text>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="cl-job-title">Job title</Label>
              <Input
                id="cl-job-title"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="Senior Software Engineer"
                maxLength={LIMITS.jobTitle}
                disabled={generating}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cl-company">Company</Label>
              <Input
                id="cl-company"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Acme Corp"
                maxLength={LIMITS.company}
                disabled={generating}
              />
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="cl-jd">Job description</Label>
              <span className="text-xs tabular-nums text-muted-foreground">
                {jobDescription.length}/{JOB_DESCRIPTION_MAX}
              </span>
            </div>
            <Textarea
              id="cl-jd"
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value.slice(0, JOB_DESCRIPTION_MAX))}
              placeholder="Paste the full job description here…"
              rows={8}
              maxLength={JOB_DESCRIPTION_MAX}
              className="min-h-[160px] resize-y"
              disabled={generating}
            />
          </div>
          <Button type="button" onClick={() => void generate()} disabled={!canGenerate} loading={generating}>
            Generate Cover Letter
          </Button>
          {limitNotice && upgradeHref ? (
            <Alert>
              <AlertDescription>
                {coverLetterLimitNotice(limitNotice.limit, limitNotice.resetsAt)}{" "}
                <Link
                  href={upgradeHref}
                  className="underline underline-offset-2"
                  onClick={(event) => {
                    if (dirty && !window.confirm("Your letter has unsaved changes. Leave this page?")) event.preventDefault();
                  }}
                >
                  {PASS_UPGRADE_LABEL}
                </Link>
              </AlertDescription>
            </Alert>
          ) : null}
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
        </CardContent>
      </Card>

      {current ? (
        <div ref={editorRef} className="scroll-mt-20">
          <Card className="wg-dash-section-card">
            <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
              <div>
                <CardTitle className="text-lg">Your letter</CardTitle>
                <CardDescription>
                  {current.jobTitle} at {current.company}. Click in the letter to edit it.
                </CardDescription>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => void saveLetter()}
                disabled={!dirty || !current.doc.body.trim()}
                loading={saving}
              >
                {dirty ? (current.savedId ? "Save changes" : "Save") : "Saved"}
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {warnings.map((warning) => (
                <Alert key={warning} variant="destructive">
                  <AlertDescription>{warning}</AlertDescription>
                </Alert>
              ))}
              {/* Typing is paused while a new draft is on its way, so nothing typed gets replaced. */}
              <fieldset disabled={generating} className="min-w-0">
                <LetterEditor
                  doc={current.doc}
                  company={current.company}
                  onChange={(doc) => setCurrent((latest) => (latest ? { ...latest, doc } : latest))}
                />
              </fieldset>
            </CardContent>
          </Card>
        </div>
      ) : null}

      <Card className="wg-dash-section-card">
        <CardHeader>
          <CardTitle className="text-base">Your Saved Cover Letters</CardTitle>
          <CardDescription>Letters you chose to keep. Open one to edit or download it.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {listLoading ? (
            <p className="text-sm text-muted-foreground">Loading saved letters…</p>
          ) : listError ? (
            <Alert variant="destructive">
              <AlertDescription>{listError}</AlertDescription>
            </Alert>
          ) : savedLetters.length === 0 ? (
            <p className="text-sm text-muted-foreground">No saved cover letters yet.</p>
          ) : (
            <ul className="space-y-3">
              {savedLetters.map((item) => (
                <li key={item.id}>
                  <SavedCoverLetterCard
                    id={item.id}
                    jobTitle={item.job_title}
                    company={item.company}
                    createdAt={item.created_at}
                    onOpen={openSaved}
                    onDelete={(deletedId) => {
                      setSavedLetters((rows) => rows.filter((row) => row.id !== deletedId));
                      setCurrent((latest) =>
                        latest?.savedId === deletedId ? { ...latest, savedId: null, savedSnapshot: null } : latest,
                      );
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

export default CoverLetterSection;
