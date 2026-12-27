"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { formFieldClasses } from "@/lib/form-field-styles";
import { cn } from "@/lib/utils";
import { MOCK_COUNTS, MOCK_LEVELS, MOCK_MINUTES, type MockSettings } from "@/lib/vault/ai-mock";
import { QUESTION_CATEGORIES, QUESTION_CATEGORY_LABELS } from "@/lib/vault/rounds";

import { AiError } from "./AiResult";
import { postAi } from "./api";

const LEVELS: Record<(typeof MOCK_LEVELS)[number], string> = {
  any: "Any level",
  fresher: "Fresher",
  experienced: "Experienced",
};

function Field({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: [string, string][];
}) {
  const id = useId();
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-role-caption font-semibold text-ink">
        {label}
      </label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)} className={cn(formFieldClasses, "min-h-11 w-full")}>
        {options.map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}

export function MockSetup({ roles, experienceId, topic }: { roles: string[]; experienceId?: string; topic?: string }) {
  const router = useRouter();
  const [form, setForm] = useState({
    role: "",
    level: "any",
    category: "any",
    difficulty: "any",
    count: "5",
    minutes: "20",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ error: string; upgrade?: boolean } | null>(null);
  const set = (key: keyof typeof form) => (value: string) => setForm((current) => ({ ...current, [key]: value }));

  async function start(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const settings = {
      ...(form.role ? { role: form.role } : {}),
      ...(experienceId ? { experienceId } : {}),
      ...(topic ? { topic } : {}),
      level: form.level,
      category: form.category,
      difficulty: form.difficulty,
      count: Number(form.count),
      minutes: Number(form.minutes),
    } as MockSettings;
    const reply = await postAi<{ id: string }>("mock", settings);
    if (reply.ok) return router.push(`/interview-vault/mock/${reply.id}`);
    setBusy(false);
    setError(reply);
  }

  return (
    <form onSubmit={start} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Role"
          value={form.role}
          onChange={set("role")}
          options={[["", "Any role"], ...roles.map((role): [string, string] => [role, role])]}
        />
        <Field label="Level" value={form.level} onChange={set("level")} options={MOCK_LEVELS.map((key) => [key, LEVELS[key]])} />
        <Field
          label="Category"
          value={form.category}
          onChange={set("category")}
          options={[["any", "Any category"], ...QUESTION_CATEGORIES.map((key): [string, string] => [key, QUESTION_CATEGORY_LABELS[key]])]}
        />
        <Field
          label="Difficulty"
          value={form.difficulty}
          onChange={set("difficulty")}
          options={[["any", "Any difficulty"], ["easy", "Easy"], ["medium", "Medium"], ["hard", "Hard"]]}
        />
        <Field label="Questions" value={form.count} onChange={set("count")} options={MOCK_COUNTS.map((n) => [String(n), `Up to ${n}`])} />
        <Field label="Length" value={form.minutes} onChange={set("minutes")} options={MOCK_MINUTES.map((n) => [String(n), `${n} minutes`])} />
      </div>
      <p className="text-role-caption text-ink-muted">
        Starting uses one of your monthly AI practice uses. Your answers are sent to our AI provider (Groq) and are not
        saved by WorkGraph.
      </p>
      <Button type="submit" className="min-h-11" disabled={busy}>
        {busy ? "Starting..." : "Start mock interview"}
      </Button>
      {error ? <AiError error={error.error} upgrade={error.upgrade} /> : null}
    </form>
  );
}
