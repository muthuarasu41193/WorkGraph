"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { Copy, Download, Printer } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import {
  HEADER_LIMITS,
  INKS,
  TEMPLATES,
  letterFileName,
  toPlainText,
  type LetterDocument,
  type LetterHeader,
} from "@/lib/cover-letters/document";
import { LETTER_PAPER_CSS, LETTER_PRINT_CSS } from "@/lib/cover-letters/paper-css";
import { LIMITS } from "@/lib/validation/primitives";

import { CoverLetterPaper } from "./CoverLetterPaper";

type Props = {
  doc: LetterDocument;
  company: string;
  onChange: (doc: LetterDocument) => void;
};

const DETAILS = [
  ["name", "Your name"],
  ["email", "Email"],
  ["phone", "Phone"],
  ["location", "City"],
  ["link", "Website or profile link"],
  ["date", "Date"],
] as const;

const CHOICE =
  "cursor-pointer rounded-control border px-3 py-2 text-role-body-small has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent";

function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The letter sheet with its template, details and downloads. */
export function LetterEditor({ doc, company, onChange }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [printing, setPrinting] = useState(false);
  // A ref, not an effect variable: printing re-renders, which re-attaches the listeners below.
  const pageTitle = useRef<string | null>(null);
  const [buildingWord, setBuildingWord] = useState(false);
  const fileName = (extension: "docx" | "txt" | "pdf") => letterFileName(doc.header.name, company, extension);

  const setHeader = (patch: Partial<LetterHeader>) => onChange({ ...doc, header: { ...doc.header, ...patch } });

  // The sheet is copied to <body> only while printing, and only when this editor is on screen.
  useEffect(() => {
    const before = () => {
      if (!rootRef.current?.offsetParent) return;
      pageTitle.current = document.title;
      document.title = fileName("pdf").replace(/\.pdf$/, "");
      flushSync(() => setPrinting(true));
    };
    const after = () => {
      if (pageTitle.current !== null) document.title = pageTitle.current;
      pageTitle.current = null;
      setPrinting(false);
    };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  });

  async function copy() {
    try {
      await navigator.clipboard.writeText(doc.body);
      toast({ title: "Copied cover letter", variant: "success" });
    } catch {
      toast({
        title: "Copy failed",
        description: "Clipboard permission was blocked. Select the letter and copy it manually.",
        variant: "error",
      });
    }
  }

  async function downloadWord() {
    setBuildingWord(true);
    try {
      const [{ Packer }, { buildLetterDocx }] = await Promise.all([import("docx"), import("@/lib/cover-letters/docx")]);
      download(await Packer.toBlob(buildLetterDocx(doc)), fileName("docx"));
    } catch {
      toast({ title: "Could not build the Word file", description: "Try again, or download PDF.", variant: "error" });
    } finally {
      setBuildingWord(false);
    }
  }

  return (
    <div ref={rootRef} className="space-y-5">
      <style>{LETTER_PAPER_CSS}</style>

      <fieldset className="space-y-2">
        <legend className="text-role-body-small font-semibold">Template</legend>
        <div className="flex flex-wrap gap-2">
          {TEMPLATES.map((template) => (
            <label
              key={template.id}
              className={`${CHOICE} ${doc.templateId === template.id ? "border-accent bg-accent-wash text-accent" : "border-hairline"}`}
            >
              <input
                type="radio"
                name="letter-template"
                className="sr-only"
                checked={doc.templateId === template.id}
                onChange={() => onChange({ ...doc, templateId: template.id })}
              />
              {template.name}
            </label>
          ))}
        </div>
        <p className="text-role-caption text-ink-muted">
          {TEMPLATES.find((template) => template.id === doc.templateId)?.hint}
        </p>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-role-body-small font-semibold">Color</legend>
        <div className="flex flex-wrap gap-2">
          {INKS.map((ink) => (
            <label
              key={ink.id}
              className={`${CHOICE} inline-flex items-center gap-2 ${doc.header.ink === ink.id ? "border-accent" : "border-hairline"}`}
            >
              <input
                type="radio"
                name="letter-ink"
                className="sr-only"
                checked={doc.header.ink === ink.id}
                onChange={() => setHeader({ ink: ink.id })}
              />
              <span aria-hidden className="size-3 rounded-full" style={{ background: ink.css }} />
              {ink.name}
            </label>
          ))}
        </div>
      </fieldset>

      <details className="rounded-control border border-hairline p-3">
        <summary className="cursor-pointer text-role-body-small font-semibold">Your details and recipient</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {DETAILS.map(([key, label]) => (
            <div key={key} className="space-y-1">
              <Label htmlFor={`cl-${key}`}>{label}</Label>
              <Input
                id={`cl-${key}`}
                value={doc.header[key]}
                maxLength={HEADER_LIMITS[key]}
                onChange={(event) => setHeader({ [key]: event.target.value })}
              />
            </div>
          ))}
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="cl-recipient">Recipient</Label>
            <Textarea
              id="cl-recipient"
              rows={3}
              value={doc.header.recipient}
              maxLength={HEADER_LIMITS.recipient}
              onChange={(event) => setHeader({ recipient: event.target.value })}
            />
          </div>
        </div>
      </details>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" onClick={() => window.print()}>
          <Printer aria-hidden className="size-4" />
          Download PDF
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => void downloadWord()} loading={buildingWord}>
          <Download aria-hidden className="size-4" />
          Word
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => download(new Blob([toPlainText(doc)], { type: "text/plain;charset=utf-8" }), fileName("txt"))}
        >
          <Download aria-hidden className="size-4" />
          Text
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => void copy()}>
          <Copy aria-hidden className="size-4" />
          Copy
        </Button>
        <p className="text-role-caption text-ink-muted">For PDF, choose “Save as PDF” in the print window.</p>
      </div>

      <div className="rounded-control border border-hairline bg-surface-sunken p-2 sm:p-4" style={{ containerType: "inline-size" }}>
        <div className="mx-auto max-w-[210mm] shadow-overlay">
          <CoverLetterPaper doc={doc} maxLength={LIMITS.coverLetter} onBodyChange={(body) => onChange({ ...doc, body })} />
        </div>
      </div>

      {printing
        ? createPortal(
            <div className="wg-letter-print">
              <style>{LETTER_PRINT_CSS}</style>
              <CoverLetterPaper doc={doc} />
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
