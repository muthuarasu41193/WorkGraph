"use client"

import type { ReactNode } from "react"
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, Trash2 } from "lucide-react"

import { ItemEditor, type Apply } from "@/components/resume-studio/ItemEditor"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { addItem, blankItem, moveSection, removeSection, renameSection, setSectionHidden } from "@/lib/resume-studio/edit"
import { RESUME_LIMITS, type ResumeSection } from "@/lib/resume-studio/schema"

type Props = { section: ResumeSection; index: number; count: number; handle: ReactNode; apply: Apply }

/** One section of the resume: its title, order, visibility and entries. */
export function SectionEditor({ section, index, count, handle, apply }: Props) {
  return (
    <section
      aria-label={section.title}
      className="mb-3 flex flex-col gap-3 rounded-[var(--radius-card)] border border-border-default bg-surface p-3"
    >
      <div className="flex items-center gap-1">
        {handle}
        <Input
          key={section.title}
          aria-label="Section title"
          defaultValue={section.title}
          maxLength={RESUME_LIMITS.title}
          className="flex-1 font-medium"
          onBlur={(event) => apply((doc) => renameSection(doc, section.id, event.target.value))}
        />
        <Button type="button" variant="ghost" size="icon-sm" aria-label={`Move ${section.title} up`} disabled={index === 0}
          onClick={() => apply((doc) => moveSection(doc, index, index - 1))}>
          <ArrowUp aria-hidden />
        </Button>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={`Move ${section.title} down`} disabled={index === count - 1}
          onClick={() => apply((doc) => moveSection(doc, index, index + 1))}>
          <ArrowDown aria-hidden />
        </Button>
        <Button type="button" variant="ghost" size="icon-sm" aria-pressed={section.hidden}
          aria-label={section.hidden ? `Show ${section.title} on the resume` : `Hide ${section.title} from the resume`}
          onClick={() => apply((doc) => setSectionHidden(doc, section.id, !section.hidden))}>
          {section.hidden ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
        </Button>
        {section.type === "custom" && (
          <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${section.title}`}
            onClick={() => apply((doc) => removeSection(doc, section.id))}>
            <Trash2 aria-hidden />
          </Button>
        )}
      </div>

      {section.hidden && <p className="text-role-caption text-fg-secondary">Hidden. This section is not on the resume.</p>}

      {section.items.map((item) => (
        <div key={item.id} className="border-t border-border-default pt-3">
          <ItemEditor sectionId={section.id} type={section.type} item={item} apply={apply} />
        </div>
      ))}

      <Button type="button" variant="outline" size="sm" className="self-start"
        disabled={section.items.length >= RESUME_LIMITS.itemsPerSection}
        onClick={() => apply((doc) => addItem(doc, section.id, blankItem(crypto.randomUUID())))}>
        <Plus aria-hidden /> Add entry
      </Button>
    </section>
  )
}
