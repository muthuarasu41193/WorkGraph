/**
 * Styles for the cover letter sheet. The same markup is shown on screen and printed, so what the
 * person sees is what "Save as PDF" produces. A letter is a document: its colors are fixed named
 * colors and do not follow the app theme.
 */
export const LETTER_PAPER_CSS = `
.wg-letter {
  --wg-letter-ink: black;
  --wg-letter-muted: color-mix(in srgb, black 62%, white);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 7mm;
  width: 100%;
  max-width: 210mm;
  min-height: 270mm;
  margin: 0 auto;
  padding: 18mm;
  background: white;
  color: black;
  font-family: Calibri, Carlito, Arial, sans-serif;
  font-size: 11pt;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.wg-letter h2, .wg-letter p { margin: 0; }
/* The app styles headings and paragraphs; the sheet keeps the template's own type and ink. */
.wg-letter h2 { font-family: inherit; letter-spacing: normal; }
.wg-letter :where(p) { color: inherit; }
.wg-letter__name { color: var(--wg-letter-ink); font-size: 20pt; font-weight: 700; line-height: 1.15; }
.wg-letter__contact { display: flex; flex-wrap: wrap; gap: 0 4mm; margin-top: 1.5mm; color: var(--wg-letter-muted); font-size: 9.5pt; }
.wg-letter__main { display: flex; flex: 1; flex-direction: column; gap: 5mm; min-width: 0; }
.wg-letter__recipient { white-space: pre-line; }
.wg-letter__body { display: flex; flex-direction: column; gap: 3.5mm; }
.wg-letter__body p { white-space: pre-line; }
.wg-letter textarea {
  display: block;
  box-sizing: border-box;
  width: 100%;
  min-height: 90mm;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  resize: none;
  overflow: hidden;
  field-sizing: content;
}
.wg-letter textarea:focus-visible { outline: 2px solid midnightblue; outline-offset: 4px; }

.wg-letter--ledger, .wg-letter--letterhead { font-family: Georgia, "Times New Roman", serif; font-size: 10.5pt; }
.wg-letter--ledger .wg-letter__head { padding-bottom: 4mm; border-bottom: 0.4mm solid var(--wg-letter-ink); }
.wg-letter--letterhead .wg-letter__head { text-align: center; }
.wg-letter--letterhead .wg-letter__name { font-weight: 400; letter-spacing: 0.12em; text-transform: uppercase; }
.wg-letter--letterhead .wg-letter__contact {
  justify-content: center;
  margin-top: 3mm;
  padding: 1.5mm 0;
  border-top: 0.25mm solid var(--wg-letter-ink);
  border-bottom: 0.25mm solid var(--wg-letter-ink);
}
.wg-letter--margin { display: grid; grid-template-columns: 46mm minmax(0, 1fr); align-content: start; gap: 9mm; }
.wg-letter--margin .wg-letter__name { font-size: 16pt; }
.wg-letter--margin .wg-letter__contact { flex-direction: column; gap: 1mm; margin-top: 4mm; }
.wg-letter--accent .wg-letter__head::before {
  content: "";
  display: block;
  width: 22mm;
  height: 1.6mm;
  margin-bottom: 4mm;
  background: var(--wg-letter-ink);
  print-color-adjust: exact;
  -webkit-print-color-adjust: exact;
}

@container (max-width: 600px) {
  .wg-letter { min-height: 0; padding: 7mm; }
  .wg-letter--margin { grid-template-columns: minmax(0, 1fr); gap: 6mm; }
}
`;

/** Added only while printing: the page then shows the letter and nothing else. */
export const LETTER_PRINT_CSS = `
.wg-letter-print { display: none; }
@media print {
  @page { size: A4; margin: 18mm; }
  html, body { background: white !important; }
  body > *:not(.wg-letter-print) { display: none !important; }
  .wg-letter-print { display: block; }
  .wg-letter-print .wg-letter { max-width: none; min-height: 0; padding: 0; }
}
`;
