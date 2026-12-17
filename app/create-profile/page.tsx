"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useDropzone } from "react-dropzone";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  FileText,
  Loader2,
  PenLine,
  UploadCloud,
} from "lucide-react";
import { AuthSplitShell } from "../../components/auth/AuthSplitShell";
import {
  MAX_RESUME_UPLOAD_BYTES,
  MAX_RESUME_UPLOAD_LABEL,
  apiErrorMessage,
  readApiJson,
  withSupabaseAuthHeaders,
} from "../../lib/api-fetch";
import { describeFetchError } from "../../lib/auth-errors";
import {
  CONTRIBUTION_TYPES,
  profileContributorInputSchema,
  profileContributorIntakeSchema,
} from "../../lib/validation";
import { ensureClientSession } from "../../lib/auth/session-client";
import { supertokensEnabled } from "../../lib/auth/config";
import {
  hardNavigate,
  loginRedirectPath,
  syncClientSession,
  syncServerAuthCookies,
} from "../../lib/client-auth";
import { atsScorePath, parseResumePath } from "../../lib/workgraph-api-routes";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type ManualState = {
  email: string;
  full_name: string;
  headline: string;
  industry: string;
  years_of_experience: string;
  summary: string;
  location: string;
  linkedin_url: string;
  github_url: string;
  website_url: string;
  skills: string;
  experience: string;
  education: string;
  contribution_types: ContributionType[];
  contributor_acknowledged: boolean;
};

type ContributionType = (typeof CONTRIBUTION_TYPES)[number];

const CONTRIBUTION_LABELS: Record<ContributionType, string> = {
  interview_experience: "Firsthand interview experience",
  preparation_guide: "Interview preparation guide",
  candidate_advice: "Advice for candidates",
};

const initialManual: ManualState = {
  email: "",
  full_name: "",
  headline: "",
  industry: "",
  years_of_experience: "",
  summary: "",
  location: "",
  linkedin_url: "",
  github_url: "",
  website_url: "",
  skills: "",
  experience: "",
  education: "",
  contribution_types: [],
  contributor_acknowledged: false,
};

function splitLines(value: string): string[] {
  return value
    .split("\n")
    .map((v) => v.trim())
    .filter(Boolean);
}

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  const kb = n / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

type Mode = "resume" | "manual";

function ContributorTrustFields({
  mode,
  manual,
  disabled,
  onChange,
  onContributionChange,
}: {
  mode: Mode;
  manual: ManualState;
  disabled: boolean;
  onChange: (patch: Partial<ManualState>) => void;
  onContributionChange: (type: ContributionType, checked: boolean) => void;
}) {
  const manualEntry = mode === "manual";
  const required = manualEntry;
  const suffix = manualEntry ? "manual" : "resume";

  return (
    <div className="space-y-7">
      <section className="space-y-4">
        <div>
          <h3 className="text-base font-semibold tracking-tight text-fg-primary">Your work context</h3>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {manualEntry
              ? "Add enough context for others to understand the experience behind your guidance."
              : "Your resume covers most of this. Add corrections if you like."}
          </p>
        </div>

        <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor={`${suffix}-full-name`}>
              Full name {required ? <span className="text-destructive">*</span> : <span className="font-normal text-muted-foreground">(optional)</span>}
            </Label>
            <Input
              id={`${suffix}-full-name`}
              autoComplete="name"
              placeholder="The name you use professionally"
              value={manual.full_name}
              onChange={(event) => onChange({ full_name: event.target.value })}
              disabled={disabled}
              required={required}
              className="h-12"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${suffix}-headline`}>
              Current or most recent role {required ? <span className="text-destructive">*</span> : <span className="font-normal text-muted-foreground">(optional)</span>}
            </Label>
            <Input
              id={`${suffix}-headline`}
              placeholder="e.g. Product Designer"
              value={manual.headline}
              onChange={(event) => onChange({ headline: event.target.value })}
              disabled={disabled}
              required={required}
              className="h-12"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${suffix}-industry`}>
              Industry or area of practice {required ? <span className="text-destructive">*</span> : <span className="font-normal text-muted-foreground">(optional)</span>}
            </Label>
            <Input
              id={`${suffix}-industry`}
              placeholder="e.g. Product design, finance"
              value={manual.industry}
              onChange={(event) => onChange({ industry: event.target.value })}
              disabled={disabled}
              required={required}
              className="h-12"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${suffix}-years`}>
              Years of relevant experience {required ? <span className="text-destructive">*</span> : <span className="font-normal text-muted-foreground">(optional)</span>}
            </Label>
            <Input
              id={`${suffix}-years`}
              type="number"
              min={0}
              max={60}
              step={1}
              inputMode="numeric"
              placeholder="e.g. 5"
              value={manual.years_of_experience}
              onChange={(event) => onChange({ years_of_experience: event.target.value })}
              disabled={disabled}
              required={required}
              className="h-12"
            />
          </div>
        </div>
      </section>

      <section className="space-y-4 border-t border-hairline pt-6">
        <div>
          <h3 className="text-base font-semibold tracking-tight text-fg-primary">Public profiles</h3>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Add links that help people find context about your work.
          </p>
        </div>

        <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor={`${suffix}-linkedin`}>
              LinkedIn profile <span className="text-destructive">*</span>
            </Label>
            <Input
              id={`${suffix}-linkedin`}
              type="url"
              autoComplete="url"
              placeholder="https://www.linkedin.com/in/your-name"
              value={manual.linkedin_url}
              onChange={(event) => onChange({ linkedin_url: event.target.value })}
              disabled={disabled}
              required
              className="h-12"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${suffix}-github`}>
              GitHub profile <span className="text-destructive">*</span>
            </Label>
            <Input
              id={`${suffix}-github`}
              type="url"
              autoComplete="url"
              placeholder="https://github.com/your-handle"
              value={manual.github_url}
              onChange={(event) => onChange({ github_url: event.target.value })}
              disabled={disabled}
              required
              className="h-12"
            />
          </div>
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Both links are required for context. They don&apos;t prove identity or guarantee approval.
        </p>
      </section>

      <section className="space-y-4 border-t border-hairline pt-6">
        <div>
          <h3 id={`${suffix}-contribution-label`} className="text-base font-semibold tracking-tight text-fg-primary">
            What would you like to contribute? <span className="text-destructive">*</span>
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Choose at least one. You can share more than one kind of guidance.
          </p>
        </div>
        <fieldset aria-labelledby={`${suffix}-contribution-label`} className="grid gap-3 sm:grid-cols-2">
          {CONTRIBUTION_TYPES.map((type) => (
            <label
              key={type}
              className={cn(
                "flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border px-4 py-3.5 text-sm leading-relaxed transition-colors duration-base hover:border-primary/50",
                manual.contribution_types.includes(type)
                  ? "border-primary/50 bg-primary/5 shadow-sm"
                  : "border-border bg-surface-raised hover:bg-surface-hover"
              )}
            >
              <input
                type="checkbox"
                checked={manual.contribution_types.includes(type)}
                onChange={(event) => onContributionChange(type, event.target.checked)}
                disabled={disabled}
                className="mt-0.5 size-4 shrink-0 accent-primary"
              />
              <span>{CONTRIBUTION_LABELS[type]}</span>
            </label>
          ))}
        </fieldset>

        <details className="group rounded-xl border border-hairline bg-muted/20">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 text-sm font-medium text-foreground marker:hidden">
            Writing tips for a trustworthy profile
            <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-base group-open:rotate-180" aria-hidden />
          </summary>
          <ul className="grid gap-2 border-t border-hairline px-4 py-4 text-sm leading-relaxed text-muted-foreground sm:grid-cols-2">
            <li>Include the role, level, and interview stage.</li>
            <li>Explain what happened and what you learned.</li>
            <li>Use clear headings and specific details.</li>
            <li>Remove names, personal data, and confidential material.</li>
          </ul>
        </details>

        <label
          className={cn(
            "flex cursor-pointer items-start gap-3 rounded-xl border p-4 text-sm leading-relaxed text-foreground transition-colors duration-base",
            manual.contributor_acknowledged
              ? "border-primary/40 bg-primary/5"
              : "border-border bg-muted/20 hover:border-primary/30"
          )}
        >
          <input
            type="checkbox"
            checked={manual.contributor_acknowledged}
            onChange={(event) => onChange({ contributor_acknowledged: event.target.checked })}
            disabled={disabled}
            required
            className="mt-0.5 size-4 shrink-0 accent-primary"
          />
          <span>
            I confirm this profile represents me. I will share genuine experience or clearly identify other sources, and will not fabricate, copy, or sell someone else&apos;s content.
          </span>
        </label>
      </section>
    </div>
  );
}

export default function CreateProfilePage() {
  const [mode, setMode] = useState<Mode>("resume");
  const [file, setFile] = useState<File | null>(null);
  const [resumeProfileSaved, setResumeProfileSaved] = useState(false);
  const [resumeProfileEmail, setResumeProfileEmail] = useState("");
  const [uploadEmail, setUploadEmail] = useState("");
  const [manual, setManual] = useState<ManualState>(initialManual);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingPhase, setLoadingPhase] = useState<"parse" | "save" | "score" | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    async function bootstrap() {
      try {
        const session = await ensureClientSession();
        if (!session) {
          hardNavigate(loginRedirectPath("/create-profile"));
          return;
        }
        if (session.email) {
          setUploadEmail((prev) => prev || session.email || "");
          setManual((prev) => ({ ...prev, email: prev.email || session.email || "" }));
        }
        setAuthReady(true);
      } catch (err) {
        setError(describeFetchError(err));
        setAuthReady(true);
      }
    }
    void bootstrap();
  }, []);

  async function requireSignedInUser() {
    const session = await ensureClientSession();
    if (!session) {
      hardNavigate(loginRedirectPath("/create-profile"));
      throw new Error("Redirecting to sign in...");
    }
    return session;
  }

  const acceptedTypes = useMemo(
    () => ({
      "application/pdf": [".pdf"],
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
    }),
    []
  );

  function updateManual(patch: Partial<ManualState>) {
    setManual((current) => ({ ...current, ...patch }));
  }

  function updateContribution(type: ContributionType, checked: boolean) {
    setManual((current) => ({
      ...current,
      contribution_types: checked
        ? Array.from(new Set([...current.contribution_types, type]))
        : current.contribution_types.filter((item) => item !== type),
    }));
  }

  const onDrop = useCallback((files: File[]) => {
    const next = files[0];
    if (!next) return;
    setFile(next);
    setResumeProfileSaved(false);
    setResumeProfileEmail("");
    setError("");
  }, []);

  const onDropRejected = useCallback(() => {
    setFile(null);
    setResumeProfileSaved(false);
    setResumeProfileEmail("");
    setError(`Use a PDF or Word document (.docx) under ${MAX_RESUME_UPLOAD_LABEL}.`);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    onDropRejected,
    accept: acceptedTypes,
    maxFiles: 1,
    maxSize: MAX_RESUME_UPLOAD_BYTES,
    disabled: isLoading,
  });

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return;

    setError("");
    setMessage("");
    const years = manual.years_of_experience.trim()
      ? Number(manual.years_of_experience)
      : undefined;
    const contributorDetails = profileContributorIntakeSchema.safeParse({
      full_name: manual.full_name.trim(),
      headline: manual.headline.trim(),
      industry: manual.industry.trim(),
      years_of_experience: years,
      linkedin_url: manual.linkedin_url.trim(),
      github_url: manual.github_url.trim(),
      contribution_types: manual.contribution_types,
      contributor_acknowledged: manual.contributor_acknowledged,
    });
    if (!contributorDetails.success) {
      setError(contributorDetails.error.issues[0]?.message ?? "Please check your contributor details.");
      return;
    }

    setIsLoading(true);
    setLoadingPhase(resumeProfileSaved ? "save" : "parse");
    try {
      await requireSignedInUser();
      let profileEmail = resumeProfileEmail;
      if (!resumeProfileSaved) {
        const data = new FormData();
        data.append("file", file);
        if (uploadEmail.trim()) data.append("email", uploadEmail.trim());

        const parseRes = await fetch(parseResumePath(), {
          method: "POST",
          headers: await withSupabaseAuthHeaders(),
          body: data,
          credentials: "include",
        });
        const parseJson = await readApiJson(parseRes);
        if (!parseRes.ok) {
          if (parseRes.status === 401) {
            hardNavigate(loginRedirectPath("/create-profile"));
            return;
          }
          throw new Error(apiErrorMessage(parseJson) || "Could not process your resume.");
        }

        const profile =
          parseJson && typeof parseJson === "object" && "profile" in parseJson
            ? (parseJson as { profile?: { email?: string } }).profile
            : undefined;
        profileEmail =
          (typeof profile?.email === "string" && profile.email.trim()) || uploadEmail.trim();
        setResumeProfileEmail(profileEmail);
        setResumeProfileSaved(true);
      }

      setLoadingPhase("save");
      const saveRes = await fetch("/api/profile", {
        method: "PATCH",
        headers: await withSupabaseAuthHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify(contributorDetails.data),
      });
      const saveJson = await readApiJson(saveRes);
      if (!saveRes.ok) {
        if (saveRes.status === 401) {
          hardNavigate(loginRedirectPath("/create-profile"));
          return;
        }
        throw new Error(apiErrorMessage(saveJson) || "Could not save contributor details.");
      }

      setLoadingPhase("score");
      const session = await ensureClientSession();
      if (session?.userId) {
        await fetch(atsScorePath(), {
          method: "POST",
          headers: await withSupabaseAuthHeaders({ "Content-Type": "application/json" }),
          credentials: "include",
          body: JSON.stringify(profileEmail ? { email: profileEmail } : {}),
        });
      }

      setMessage("Profile saved. Taking you to your profile.");
      if (!supertokensEnabled()) {
        await syncClientSession();
        await syncServerAuthCookies();
      }
      hardNavigate("/profile");
    } catch (err) {
      setError(describeFetchError(err));
    } finally {
      setIsLoading(false);
      setLoadingPhase(null);
    }
  }

  async function handleManual(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsLoading(true);
    setError("");
    setMessage("");
    try {
      await requireSignedInUser();
      const parsed = profileContributorInputSchema.safeParse({
        email: manual.email.trim(),
        full_name: manual.full_name.trim(),
        headline: manual.headline.trim(),
        industry: manual.industry.trim(),
        years_of_experience: Number(manual.years_of_experience),
        summary: manual.summary.trim(),
        location: manual.location.trim(),
        linkedin_url: manual.linkedin_url.trim(),
        github_url: manual.github_url.trim(),
        website_url: manual.website_url.trim(),
        skills: splitLines(manual.skills),
        experience: splitLines(manual.experience),
        education: splitLines(manual.education),
        contribution_types: manual.contribution_types,
        contributor_acknowledged: manual.contributor_acknowledged,
      });
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? "Please check your profile details.");
      }
      const payload = parsed.data;

      const saveRes = await fetch("/api/profile", {
        method: "POST",
        headers: await withSupabaseAuthHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const saveJson = await readApiJson(saveRes);
      if (!saveRes.ok) {
        if (saveRes.status === 401) {
          hardNavigate(loginRedirectPath("/create-profile"));
          return;
        }
        throw new Error(apiErrorMessage(saveJson) || "Could not save your profile.");
      }

      const session = await ensureClientSession();
      if (session?.userId) {
        await fetch(atsScorePath(), {
          method: "POST",
          headers: await withSupabaseAuthHeaders({ "Content-Type": "application/json" }),
          credentials: "include",
          body: JSON.stringify(payload.email ? { email: payload.email } : {}),
        });
      }

      setMessage("Profile saved. Taking you to your profile.");
      if (!supertokensEnabled()) {
        await syncClientSession();
        await syncServerAuthCookies();
      }
      hardNavigate("/profile");
    } catch (err) {
      setError(describeFetchError(err));
    } finally {
      setIsLoading(false);
    }
  }

  if (!authReady) {
    return (
      <AuthSplitShell
        wide
        panelEyebrow="Your WorkGraph profile"
        panelHeadline="Make good interview advice easier to trust."
        panelDescription="Checking your session…"
        highlights={["Choose resume upload or manual entry", "Add required LinkedIn and GitHub profiles", "Share clear, privacy-safe guidance"]}
      >
        <div className="flex items-center justify-center py-16 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
          Verifying sign-in…
        </div>
      </AuthSplitShell>
    );
  }

  return (
    <AuthSplitShell
      wide
      panelEyebrow="A stronger community starts with trust"
      panelHeadline="Make good interview advice easier to trust."
      panelDescription="Add enough work context for people to understand your experience, then share guidance with clarity and care."
      highlights={[
        "Upload a PDF or DOCX resume, or fill out the profile yourself",
        "LinkedIn and GitHub links are required for context",
        "Clear prompts help keep shared experiences useful and respectful",
      ]}
    >
      <div className="wg-auth-enter space-y-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-3xl font-semibold tracking-tight text-foreground">Set up your contributor profile</h2>
            <p className="mt-2 max-w-2xl text-md leading-relaxed text-muted-foreground">
              Account created. Choose resume upload or manual entry. Both paths ask for the same public profile links and contribution guidelines.
            </p>
          </div>
          <Button asChild variant="link" className="shrink-0 px-0">
            <Link href="/profile">
              View profile
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </Button>
        </div>

        <Tabs
          value={mode}
          onValueChange={(v) => {
            setMode(v as Mode);
            setError("");
          }}
        >
          <TabsList className="h-12 w-full rounded-control bg-muted/60 p-1 sm:w-auto sm:min-w-[360px]">
            <TabsTrigger value="resume" className="flex-1 gap-2 rounded-full">
              <UploadCloud className="h-4 w-4 shrink-0" aria-hidden />
              Import resume
            </TabsTrigger>
            <TabsTrigger value="manual" className="flex-1 gap-2 rounded-full">
              <PenLine className="h-4 w-4 shrink-0" aria-hidden />
              Manual entry
            </TabsTrigger>
          </TabsList>

          <TabsContent value="resume" className="mt-5">
            <Card className="border-hairline bg-background p-0 shadow-sm">
              <CardContent className="gap-6 p-5 sm:p-7">
                {message ? (
                  <Alert className="border-positive-wash bg-positive-wash text-positive">
                    <AlertDescription>{message}</AlertDescription>
                  </Alert>
                ) : null}
                {error ? (
                  <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                ) : null}

                <form className="space-y-8" onSubmit={handleUpload}>
                  <section className="space-y-2 rounded-xl border border-hairline bg-muted/20 p-4 sm:p-5">
                    <Label htmlFor="profile-email-fallback">
                      Contact email <span className="font-normal text-muted-foreground">(optional)</span>
                    </Label>
                    <p className="text-sm leading-relaxed text-muted-foreground">Only needed if your resume doesn&apos;t include a readable email.</p>
                    <Input
                      id="profile-email-fallback"
                      type="email"
                      autoComplete="email"
                      placeholder="you@company.com"
                      value={uploadEmail}
                      onChange={(e) => setUploadEmail(e.target.value)}
                      disabled={isLoading}
                      className="h-12"
                    />
                  </section>

                  <ContributorTrustFields
                    mode="resume"
                    manual={manual}
                    disabled={isLoading}
                    onChange={updateManual}
                    onContributionChange={updateContribution}
                  />

                  <div className="space-y-2">
                    <Label htmlFor="resume-upload">Resume file <span className="text-destructive">*</span></Label>
                    <p className="text-sm text-muted-foreground">
                      PDF or DOCX · up to {MAX_RESUME_UPLOAD_LABEL} ({formatBytes(MAX_RESUME_UPLOAD_BYTES)})
                    </p>

                    {!file ? (
                      <div
                        {...getRootProps()}
                        className={cn(
                          "group mt-2 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-10 text-center transition-all duration-base sm:py-12",
                          isDragActive
                            ? "scale-[1.01] border-primary bg-primary/5"
                            : "border-border bg-muted/20 hover:border-primary/40 hover:bg-primary/[0.03] hover:shadow-sm",
                          isLoading && "pointer-events-none opacity-50"
                        )}
                      >
                        <input {...getInputProps({ id: "resume-upload" })} />
                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-background shadow-sm ring-1 ring-border">
                          <FileText className="h-5 w-5 text-primary" aria-hidden />
                        </div>
                        <p className="mt-4 text-base font-semibold text-foreground">
                          {isDragActive ? "Drop your file here" : "Drag & drop your resume"}
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">or choose a file from your device</p>
                      </div>
                    ) : (
                      <div className="mt-1 flex items-center gap-3 rounded-xl border border-border bg-muted/40 px-4 py-3.5">
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-positive" aria-hidden />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-foreground">{file.name}</p>
                          <p className="text-xs text-muted-foreground">{formatBytes(file.size)}</p>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isLoading}
                          onClick={() => {
                            setFile(null);
                            setResumeProfileSaved(false);
                            setResumeProfileEmail("");
                          }}
                        >
                          Remove
                        </Button>
                      </div>
                    )}
                  </div>

                  <Button type="submit" disabled={isLoading || !file} className="h-12 w-full rounded-control text-md transition-transform duration-base hover:-translate-y-0.5">
                    {isLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                        {loadingPhase === "parse"
                          ? "Reading resume…"
                          : loadingPhase === "save"
                            ? "Saving profile details…"
                            : "Finalizing…"}
                      </>
                    ) : (
                      <>
                        Continue
                        <ArrowRight className="h-4 w-4" aria-hidden />
                      </>
                    )}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="manual" className="mt-5">
            <Card className="border-hairline bg-background p-0 shadow-sm">
              <CardContent className="gap-6 p-5 sm:p-7">
                {message ? (
                  <Alert className="border-positive-wash bg-positive-wash text-positive">
                    <AlertDescription>{message}</AlertDescription>
                  </Alert>
                ) : null}
                {error ? (
                  <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                ) : null}

                <form className="space-y-8" onSubmit={handleManual}>
                  <section className="space-y-2 rounded-xl border border-hairline bg-muted/20 p-4 sm:p-5">
                    <div>
                      <h3 className="text-base font-semibold tracking-tight text-fg-primary">Contact information</h3>
                      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Use the email connected to your WorkGraph account.</p>
                    </div>
                    <Label htmlFor="manual-email">
                      Email <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="manual-email"
                      required
                      type="email"
                      autoComplete="email"
                      placeholder="you@company.com"
                      value={manual.email}
                      onChange={(e) => setManual((p) => ({ ...p, email: e.target.value }))}
                      disabled={isLoading}
                      className="h-12"
                    />
                  </section>

                  <ContributorTrustFields
                    mode="manual"
                    manual={manual}
                    disabled={isLoading}
                    onChange={updateManual}
                    onContributionChange={updateContribution}
                  />

                  <section className="space-y-5 border-t border-hairline pt-6">
                    <div>
                      <h3 className="text-base font-semibold tracking-tight text-fg-primary">Add more profile detail</h3>
                      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">These details help people understand your experience and areas of expertise.</p>
                    </div>
                    <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="manual-location">Location</Label>
                        <Input
                          id="manual-location"
                          type="text"
                          placeholder="Chennai, India"
                          value={manual.location}
                          onChange={(e) => setManual((p) => ({ ...p, location: e.target.value }))}
                          disabled={isLoading}
                          className="h-12"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="manual-website">Website / Portfolio</Label>
                        <Input
                          id="manual-website"
                          type="url"
                          placeholder="https://yourportfolio.com"
                          value={manual.website_url}
                          onChange={(e) => setManual((p) => ({ ...p, website_url: e.target.value }))}
                          disabled={isLoading}
                          className="h-12"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="manual-summary">Professional summary</Label>
                      <Textarea
                        id="manual-summary"
                        rows={3}
                        placeholder="Write a concise summary recruiters can skim quickly."
                        value={manual.summary}
                        onChange={(e) => setManual((p) => ({ ...p, summary: e.target.value }))}
                        disabled={isLoading}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="manual-skills">Areas of expertise <span className="text-destructive">*</span></Label>
                      <p className="text-sm text-muted-foreground">Add at least one, one per line.</p>
                      <Textarea
                        id="manual-skills"
                        rows={3}
                        placeholder={"TypeScript\nDistributed systems\nStakeholder communication"}
                        value={manual.skills}
                        onChange={(e) => setManual((p) => ({ ...p, skills: e.target.value }))}
                        disabled={isLoading}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="manual-exp">Relevant experience <span className="text-destructive">*</span></Label>
                      <p className="text-sm text-muted-foreground">At least one role, internship, or relevant project. Use one entry per line.</p>
                      <Textarea
                        id="manual-exp"
                        rows={3}
                        placeholder="Senior Engineer — Acme (2021–present)…"
                        value={manual.experience}
                        onChange={(e) => setManual((p) => ({ ...p, experience: e.target.value }))}
                        disabled={isLoading}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="manual-edu">Education</Label>
                      <p className="text-sm text-muted-foreground">One entry per line.</p>
                      <Textarea
                        id="manual-edu"
                        rows={2}
                        placeholder="M.S. Computer Science — State University"
                        value={manual.education}
                        onChange={(e) => setManual((p) => ({ ...p, education: e.target.value }))}
                        disabled={isLoading}
                      />
                    </div>
                  </section>

                  <Button type="submit" disabled={isLoading} className="h-12 w-full rounded-control text-md transition-transform duration-base hover:-translate-y-0.5">
                    {isLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                        Saving…
                      </>
                    ) : (
                      <>
                        Save profile
                        <ArrowRight className="h-4 w-4" aria-hidden />
                      </>
                    )}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        <p className="text-center text-xs leading-relaxed text-muted-foreground/70">
          Trouble importing? Confirm you&apos;re signed in, then try manual entry or a different file format.
        </p>

        <p className="text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link href="/login?next=/create-profile" className="font-semibold text-primary underline decoration-primary/30 underline-offset-4">
            Sign in
          </Link>
        </p>
      </div>
    </AuthSplitShell>
  );
}
