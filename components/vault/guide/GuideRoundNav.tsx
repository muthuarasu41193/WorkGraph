"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FOCUS_RING } from "@/lib/focus-ring";
import { cn } from "@/lib/utils";

export type GuideSection = { id: string; label: string };

/** Jump between the parts of a guide: a selector on phones, a side list on wide screens. */
export function GuideRoundNav({ sections }: { sections: GuideSection[] }) {
  function jump(id: string) {
    window.history.replaceState(null, "", `#${id}`);
    document.getElementById(id)?.scrollIntoView();
  }

  return (
    <nav aria-label="Guide sections" className="min-w-0 lg:sticky lg:top-24 lg:self-start">
      <div className="lg:hidden">
        <Select value="" onValueChange={jump}>
          <SelectTrigger aria-label="Go to a section" className="min-h-11 w-full">
            <SelectValue placeholder={`Go to a section (${sections.length})`} />
          </SelectTrigger>
          <SelectContent>
            {sections.map((section) => (
              <SelectItem key={section.id} value={section.id}>
                {section.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <ul className="hidden border-l border-hairline lg:block">
        {sections.map((section) => (
          <li key={section.id}>
            <a
              href={`#${section.id}`}
              className={cn("block px-3 py-2 text-role-caption text-ink-muted hover:text-ink [overflow-wrap:anywhere]", FOCUS_RING)}
            >
              {section.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
