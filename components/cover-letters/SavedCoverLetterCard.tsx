"use client";

import { CompanyLogo } from "@/components/jobs/CompanyLogo";
import { useState } from "react";
import { Copy, Trash2 } from "lucide-react";
import { apiErrorMessage, readApiJson, withSupabaseAuthHeaders } from "@/lib/api-fetch";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type OpenedLetter = {
  id: string;
  jobTitle: string;
  company: string;
  createdAt: string;
  letter: string;
  templateId: unknown;
  header: unknown;
};

export type SavedCoverLetterCardProps = {
  id: string;
  jobTitle: string;
  company: string;
  createdAt: string;
  onDelete: (id: string) => void;
  onOpen: (letter: OpenedLetter) => void;
};

export default function SavedCoverLetterCard({
  id,
  jobTitle,
  company,
  createdAt,
  onDelete,
  onOpen,
}: SavedCoverLetterCardProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loadingLetter, setLoadingLetter] = useState(false);
  const [copying, setCopying] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dateLabel = (() => {
    const parsed = new Date(createdAt);
    return Number.isNaN(parsed.getTime()) ? createdAt : parsed.toLocaleDateString();
  })();

  async function loadLetter(): Promise<OpenedLetter | null> {
    setLoadingLetter(true);
    setError(null);
    try {
      const headers = await withSupabaseAuthHeaders();
      const res = await fetch(`/api/cover-letters/${id}`, { headers });
      const data = (await readApiJson(res)) as { letter?: string; template_id?: unknown; header?: unknown };
      if (!res.ok || typeof data.letter !== "string" || !data.letter.trim()) {
        setError(apiErrorMessage(data) ?? "Could not load this cover letter.");
        return null;
      }
      return {
        id,
        jobTitle,
        company,
        createdAt,
        letter: data.letter,
        templateId: data.template_id,
        header: data.header,
      };
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load this cover letter.");
      return null;
    } finally {
      setLoadingLetter(false);
    }
  }

  async function handleOpen() {
    const opened = await loadLetter();
    if (opened) onOpen(opened);
  }

  async function handleCopy() {
    setCopying(true);
    setError(null);
    try {
      const opened = await loadLetter();
      if (!opened) return;
      await navigator.clipboard.writeText(opened.letter);
      toast({ title: "Copied cover letter", variant: "success" });
    } catch {
      toast({
        title: "Copy failed",
        description: "Clipboard permission was blocked. Open the letter and copy it from there.",
        variant: "error",
      });
    } finally {
      setCopying(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    setError(null);
    try {
      const headers = await withSupabaseAuthHeaders();
      const res = await fetch(`/api/cover-letters/${id}`, { method: "DELETE", headers });
      const data = await readApiJson(res);
      if (!res.ok) {
        setError(apiErrorMessage(data) ?? "Could not delete this cover letter.");
        return;
      }
      setConfirmOpen(false);
      toast({ title: "Cover letter deleted", variant: "success" });
      onDelete(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete this cover letter.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <Card className="wg-dash-section-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{jobTitle}</CardTitle>
          <CardDescription>
            <span className="flex items-center gap-2"><CompanyLogo company={company} size="sm" />{company} · {dateLabel}</span>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => void handleOpen()} disabled={loadingLetter}>
              Open and edit
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => void handleCopy()} loading={copying}>
              <Copy className="h-4 w-4" />
              Copy
            </Button>
            <Button type="button" variant="destructive" size="sm" onClick={() => setConfirmOpen(true)}>
              <Trash2 className="h-4 w-4" />
              Delete
            </Button>
          </div>
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
        </CardContent>
      </Card>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete this cover letter?</DialogTitle>
            <DialogDescription>
              This removes the saved letter for {jobTitle} at {company}. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmOpen(false)} disabled={deleting}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={() => void handleDelete()} loading={deleting}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
