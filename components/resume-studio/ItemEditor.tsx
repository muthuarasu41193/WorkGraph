"use client"

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react"

import { SortableList } from "@/components/resume-studio/SortableList"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { addBullet, moveBullet, removeBullet, removeItem, updateBullet, updateItem } from "@/lib/resume-studio/edit"
import { RESUME_LIMITS, type ResumeDocument, type ResumeItem, type SectionType } from "@/lib/resume-studio/schema"

/** Applies an edit to the document. Edits with the same `mergeKey` in a row become one undo step. */
export type Apply = (change: (doc: ResumeDocument) => ResumeDocument, mergeKey?: string) => void

const HEADING_LABELS: Record<SectionType, [string, string]> = {
  summary: ["", ""],
  experience: ["Role", "Company"],
  education: ["Degree", "School"],
  skills: ["", ""],
  projects: ["Project", "Details"],
  certifications: ["Certification", "Issuer"],
  custom: ["Heading", "Details"],
}

type Props = { sectionId: string; type: SectionType; item: ResumeItem; apply: Apply }

function parseTags(text: string): string[] {
  return text
    .split(",")
    .map((tag) => tag.trim().slice(0, RESUME_LIMITS.tagChars))
    .filter(Boolean)
    .slice(0, RESUME_LIMITS.tagsPerItem)
}

function BulletRows({ sectionId, item, apply, label }: Omit<Props, "type"> & { label: string }) {
  const ids = item.bullets.map((bullet) => bullet.id)
  return (
    <div className="flex flex-col gap-2">
      <SortableList
        ids={ids}
        onMove={(from, to) => apply((doc) => moveBullet(doc, sectionId, item.id, from, to))}
        renderRow={(id, index, handle) => {
          const bullet = item.bullets[index]
          return (
            <div className="flex items-start gap-1 py-1">
              {handle}
              <Textarea
                aria-label={`${label} ${index + 1}`}
                value={bullet.text}
                maxLength={RESUME_LIMITS.bulletText}
                className="min-h-10 flex-1"
                onChange={(event) => apply((doc) => updateBullet(doc, sectionId, item.id, id, event.target.value), id)}
              />
              <Button type="button" variant="ghost" size="icon-sm" aria-label={`Move ${label.toLowerCase()} up`} disabled={index === 0}
                onClick={() => apply((doc) => moveBullet(doc, sectionId, item.id, index, index - 1))}>
                <ArrowUp aria-hidden />
              </Button>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={`Move ${label.toLowerCase()} down`} disabled={index === ids.length - 1}
                onClick={() => apply((doc) => moveBullet(doc, sectionId, item.id, index, index + 1))}>
                <ArrowDown aria-hidden />
              </Button>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${label.toLowerCase()}`}
                onClick={() => apply((doc) => removeBullet(doc, sectionId, item.id, id))}>
                <Trash2 aria-hidden />
              </Button>
            </div>
          )
        }}
      />
      <Button type="button" variant="outline" size="sm" className="self-start"
        disabled={item.bullets.length >= RESUME_LIMITS.bulletsPerItem}
        onClick={() => apply((doc) => addBullet(doc, sectionId, item.id, { id: crypto.randomUUID(), text: "" }))}>
        <Plus aria-hidden /> Add {label.toLowerCase()}
      </Button>
    </div>
  )
}

function TextField({ label, value, max, onChange, placeholder }: { label: string; value: string; max: number; onChange: (value: string) => void; placeholder?: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <Label>{label}</Label>
      <Input value={value} maxLength={max} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
    </div>
  )
}

export function ItemEditor({ sectionId, type, item, apply }: Props) {
  const [headingLabel, subLabel] = HEADING_LABELS[type]
  const patch = (change: Parameters<typeof updateItem>[3], key: string) =>
    apply((doc) => updateItem(doc, sectionId, item.id, change), `${item.id}:${key}`)

  if (type === "summary") {
    return <BulletRows sectionId={sectionId} item={item} apply={apply} label="Paragraph" />
  }

  if (type === "skills") {
    return (
      <div className="flex flex-col gap-1">
        <Label>Skills, separated by commas</Label>
        <Input
          key={item.tags.join("|")}
          defaultValue={item.tags.join(", ")}
          onBlur={(event) => patch({ tags: parseTags(event.target.value) }, "tags")}
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-3">
        <TextField label={headingLabel} value={item.heading} max={RESUME_LIMITS.heading} onChange={(heading) => patch({ heading }, "heading")} />
        <TextField label={subLabel} value={item.subheading} max={RESUME_LIMITS.heading} onChange={(subheading) => patch({ subheading }, "subheading")} />
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <TextField label="Start" value={item.start} max={RESUME_LIMITS.date} placeholder="2021-01" onChange={(start) => patch({ start }, "start")} />
        <TextField label="End" value={item.end} max={RESUME_LIMITS.date} placeholder="2023-06" onChange={(end) => patch({ end }, "end")} />
        <Label className="pb-2">
          <input type="checkbox" checked={item.current} onChange={(event) => patch({ current: event.target.checked }, "current")} />
          Current
        </Label>
      </div>
      <BulletRows sectionId={sectionId} item={item} apply={apply} label="Bullet" />
      <Button type="button" variant="ghost" size="sm" className="self-start"
        onClick={() => apply((doc) => removeItem(doc, sectionId, item.id))}>
        <Trash2 aria-hidden /> Remove entry
      </Button>
    </div>
  )
}
