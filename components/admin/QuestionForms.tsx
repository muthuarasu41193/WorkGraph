"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { useAdminAction, type ActionFeedback } from "@/components/admin/useAdminAction";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  DIFFICULTIES,
  DIFFICULTY_NAMES,
  DRIVE_NAMES,
  DRIVE_TYPES,
  EXPERIENCE_LEVELS,
  EXPERIENCE_NAMES,
  LABELS,
  LABEL_NAMES,
  ROUNDS,
  ROUND_NAMES,
  STATUSES,
} from "@/lib/questions/taxonomy";

const URL_PATH = "/api/admin/questions";
const SELECT_CLASS = "h-11 w-full rounded-md border border-input bg-background px-3 text-sm";

function Feedback({ feedback }: { feedback: ActionFeedback }) {
  if (feedback.kind === "idle") return null;
  return (
    <p role="status" className={feedback.kind === "error" ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
      {feedback.message}
    </p>
  );
}

function Choice(props: { name: string; label: string; value: string; options: readonly (readonly [string, string])[] }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={props.name}>{props.label}</Label>
      <select id={props.name} name={props.name} defaultValue={props.value} className={SELECT_CLASS}>
        {props.options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}

function TextField(props: { name: string; label: string; value: string; required?: boolean; type?: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={props.name}>{props.label}</Label>
      <Input id={props.name} name={props.name} type={props.type ?? "text"} defaultValue={props.value} required={props.required} />
    </div>
  );
}

export type QuestionFormValues = {
  id?: string;
  companySlug: string;
  title: string;
  role: string;
  round: string;
  topic: string;
  difficulty: string;
  experienceLevel: string;
  driveType: string;
  location: string;
  label: string;
  status: string;
  lastReportedOn: string;
  body: string;
  checklist: string[];
};

export function QuestionForm({
  values,
  companies,
}: {
  values: QuestionFormValues;
  companies: { slug: string; name: string }[];
}) {
  const router = useRouter();
  const { submit, busy, feedback } = useAdminAction(URL_PATH);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "");
    const saved = await submit(
      {
        action: "save_question",
        ...(values.id ? { id: values.id } : {}),
        companySlug: text("companySlug"),
        title: text("title"),
        role: text("role"),
        round: text("round"),
        topic: text("topic"),
        difficulty: text("difficulty"),
        experienceLevel: text("experienceLevel"),
        driveType: text("driveType"),
        location: text("location"),
        label: text("label"),
        status: text("status"),
        lastReportedOn: text("lastReportedOn"),
        body: text("body"),
        checklist: text("checklist").split("\n").map((line) => line.trim()).filter(Boolean),
      },
      "Saved.",
    );
    if (saved && !values.id) router.push("/admin/questions");
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Choice name="companySlug" label="Company" value={values.companySlug} options={companies.map((c) => [c.slug, c.name] as const)} />
      <TextField name="title" label="Title (public, do not give away the full question)" value={values.title} required />
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField name="role" label="Role" value={values.role} required />
        <TextField name="topic" label="Topic" value={values.topic} required />
        <Choice name="round" label="Round" value={values.round} options={ROUNDS.map((v) => [v, ROUND_NAMES[v]] as const)} />
        <Choice name="difficulty" label="Difficulty" value={values.difficulty} options={DIFFICULTIES.map((v) => [v, DIFFICULTY_NAMES[v]] as const)} />
        <Choice name="experienceLevel" label="For" value={values.experienceLevel} options={EXPERIENCE_LEVELS.map((v) => [v, EXPERIENCE_NAMES[v]] as const)} />
        <Choice name="driveType" label="Hiring drive" value={values.driveType} options={DRIVE_TYPES.map((v) => [v, DRIVE_NAMES[v]] as const)} />
        <Choice name="label" label="Source label" value={values.label} options={LABELS.map((v) => [v, LABEL_NAMES[v]] as const)} />
        <Choice name="status" label="Status" value={values.status} options={STATUSES.map((v) => [v, v === "draft" ? "Draft (hidden)" : "Published"] as const)} />
        <TextField name="location" label="Location (optional)" value={values.location} />
        <TextField name="lastReportedOn" label="Last reported (Reported only)" value={values.lastReportedOn} type="date" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="body">Question text (locked)</Label>
        <Textarea id="body" name="body" defaultValue={values.body} rows={8} required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="checklist">Answer checklist, one point per line (locked)</Label>
        <Textarea id="checklist" name="checklist" defaultValue={values.checklist.join("\n")} rows={6} />
      </div>
      <Button type="submit" disabled={busy}>
        {busy ? "Saving..." : "Save question"}
      </Button>
      <Feedback feedback={feedback} />
    </form>
  );
}

export function ReviewToggle({ id, reviewed }: { id: string; reviewed: boolean }) {
  const { submit, busy, feedback } = useAdminAction(URL_PATH);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        type="button"
        variant="outline"
        disabled={busy}
        onClick={() => submit({ action: "set_reviewed", id, reviewed: !reviewed }, reviewed ? "Marked not reviewed." : "Marked reviewed.")}
      >
        {reviewed ? "Mark as not reviewed" : "I have reviewed this"}
      </Button>
      <Feedback feedback={feedback} />
    </div>
  );
}

export function CompanyForm() {
  const { submit, busy, feedback } = useAdminAction(URL_PATH);
  const [formKey, setFormKey] = useState(0);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const saved = await submit(
      {
        action: "save_company",
        slug: String(form.get("slug") ?? ""),
        name: String(form.get("name") ?? ""),
        jobKeys: String(form.get("jobKeys") ?? "").split(",").map((key) => key.trim().toLowerCase()).filter(Boolean),
      },
      "Company saved.",
    );
    if (saved) setFormKey((key) => key + 1);
  }

  return (
    <form key={formKey} onSubmit={onSubmit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <TextField name="slug" label="Address name, e.g. tcs" value="" required />
        <TextField name="name" label="Company name" value="" required />
        <TextField name="jobKeys" label="Job company names, comma separated (blank keeps saved)" value="" />
      </div>
      <Button type="submit" variant="outline" disabled={busy}>
        {busy ? "Saving..." : "Save company"}
      </Button>
      <Feedback feedback={feedback} />
    </form>
  );
}
