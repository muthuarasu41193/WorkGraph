"use client";

import { useDraggable } from "@dnd-kit/core";
import { CompanyLogo } from "@/components/jobs/CompanyLogo";
import { CSS } from "@dnd-kit/utilities";
import { format, parseISO } from "date-fns";
import { GripVertical } from "lucide-react";
import { iconClass } from "@/lib/icon-styles";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { FollowUpBadge, FollowUpSuggestion } from "@/components/applications/FollowUpBadge";
import type { Application } from "@/lib/applications";
import { PrepForThisLink } from "@/components/prep-pack/PrepForThisLink";

type Props = {
  application: Application;
  onOpen: (application: Application) => void;
};

function formatDateLabel(iso: string): string {
  try {
    return format(parseISO(iso.length === 10 ? `${iso}T00:00:00` : iso), "MMM d, yyyy");
  } catch {
    return iso;
  }
}

export default function ApplicationCard({ application, onOpen }: Props) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: application.id,
    data: { type: "application", application },
  });

  return (
    <Card
      ref={setNodeRef}
      style={{
        transform: CSS.Translate.toString(transform),
      }}
      className={cn(
        "wg-dash-section-card cursor-pointer border-border bg-card shadow-sm transition-shadow hover:shadow-md",
        isDragging && "opacity-40 ring-2 ring-[var(--dash-accent)]",
      )}
      onClick={() => onOpen(application)}
    >
      <CardContent className="p-3">
        <div className="flex items-start gap-2">
          <button
            type="button"
            className="inline-flex size-11 shrink-0 touch-none items-center justify-center rounded-control text-muted-foreground hover:text-foreground"
            aria-label="Drag application"
            onClick={(e) => e.stopPropagation()}
            {...listeners}
            {...attributes}
          >
            <GripVertical className={iconClass()} />
          </button>
          <CompanyLogo company={application.company} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold leading-snug">{application.role}</p>
            <p className="truncate text-xs text-muted-foreground">{application.company}</p>
            <dl className="mt-2 space-y-0.5 text-xs text-muted-foreground">
              <div className="flex justify-between gap-2">
                <dt>Applied</dt>
                <dd className="tabular-nums text-foreground/80">
                  {formatDateLabel(application.applied_date)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>Updated</dt>
                <dd className="tabular-nums text-foreground/80">
                  {formatDateLabel(application.updated_at)}
                </dd>
              </div>
            </dl>
            <FollowUpBadge application={application} />
            <FollowUpSuggestion application={application} className="mt-1" />
            {application.status === "rejected" || application.status === "offer" ? null : (
              <PrepForThisLink applicationId={application.id} />
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
