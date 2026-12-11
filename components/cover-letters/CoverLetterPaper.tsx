"use client";

import { useLayoutEffect, useRef, type CSSProperties } from "react";

import { contactItems, inkOf, paragraphs, type LetterDocument } from "@/lib/cover-letters/document";

type Props = {
  doc: LetterDocument;
  /** Given: the body is typed into on the sheet. Omitted: the sheet is read only, for printing. */
  onBodyChange?: (body: string) => void;
  maxLength?: number;
};

function BodyField({ value, onChange, maxLength }: { value: string; onChange: (v: string) => void; maxLength?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);

  // `field-sizing: content` grows the box where supported; this covers the other browsers.
  useLayoutEffect(() => {
    const field = ref.current;
    if (!field) return;
    const fit = () => {
      if (!field.offsetParent) return;
      field.style.height = "auto";
      field.style.height = `${field.scrollHeight}px`;
    };
    fit();
    // A new template, a narrower window or the view being shown again also changes the height needed.
    if (typeof ResizeObserver === "undefined" || !field.parentElement) return;
    let width = -1;
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width === width) return;
      width = entry.contentRect.width;
      fit();
    });
    observer.observe(field.parentElement);
    return () => observer.disconnect();
  }, [value]);

  return (
    <textarea
      ref={ref}
      aria-label="Letter text"
      value={value}
      maxLength={maxLength}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

export function CoverLetterPaper({ doc, onBodyChange, maxLength }: Props) {
  const { header, templateId } = doc;
  const contact = contactItems(header);

  return (
    <article className={`wg-letter wg-letter--${templateId}`} style={{ "--wg-letter-ink": inkOf(header.ink).css } as CSSProperties}>
      <header className="wg-letter__head">
        {header.name.trim() ? <h2 className="wg-letter__name">{header.name}</h2> : null}
        {contact.length ? (
          <p className="wg-letter__contact">
            {contact.map((item, index) => (
              <span key={`${index}-${item}`}>{item}</span>
            ))}
          </p>
        ) : null}
      </header>
      <div className="wg-letter__main">
        {header.date.trim() ? <p>{header.date}</p> : null}
        {header.recipient.trim() ? <p className="wg-letter__recipient">{header.recipient.trim()}</p> : null}
        <div className="wg-letter__body">
          {onBodyChange ? (
            <BodyField value={doc.body} onChange={onBodyChange} maxLength={maxLength} />
          ) : (
            paragraphs(doc.body).map((text, index) => <p key={index}>{text}</p>)
          )}
        </div>
      </div>
    </article>
  );
}
