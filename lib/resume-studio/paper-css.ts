/**
 * Styles for the resume paper. The same markup is the on-screen preview and the printed page,
 * so what the person sees is what "Save as PDF" produces. A resume is a document, so its colours
 * are fixed named colours (black on white) and do not follow the app theme.
 */
export const RESUME_PAPER_CSS = `
.wg-resume {
  --wg-resume-ink: black;
  --wg-resume-muted: color-mix(in srgb, black 62%, white);
  --wg-resume-rule: color-mix(in srgb, black 25%, white);
  box-sizing: border-box;
  width: 100%;
  max-width: 210mm;
  margin: 0 auto;
  padding: 15mm;
  background: white;
  color: var(--wg-resume-ink);
  font-family: Georgia, "Times New Roman", serif;
  font-size: 10.5pt;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.wg-resume h1, .wg-resume h2, .wg-resume h3, .wg-resume p, .wg-resume ul { margin: 0; }
.wg-resume a { color: inherit; text-decoration: underline; }
.wg-resume__header { margin-bottom: 4mm; }
.wg-resume h1 { font-size: 20pt; line-height: 1.15; }
.wg-resume__headline { color: var(--wg-resume-muted); font-size: 11pt; }
.wg-resume__contact { display: flex; flex-wrap: wrap; gap: 0 3mm; color: var(--wg-resume-muted); font-size: 9.5pt; }
.wg-resume__section { margin-top: 4mm; break-inside: auto; }
.wg-resume h2 {
  font-size: 10.5pt;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  border-bottom: 0.3mm solid var(--wg-resume-rule);
  padding-bottom: 0.8mm;
  margin-bottom: 2mm;
}
.wg-resume__item { margin-top: 2.5mm; break-inside: avoid; }
.wg-resume__item-head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 4mm; }
.wg-resume h3 { font-size: 10.5pt; }
.wg-resume__sub, .wg-resume__dates { color: var(--wg-resume-muted); }
.wg-resume ul { padding-left: 5mm; margin-top: 1mm; }
.wg-resume li { margin-top: 0.6mm; }

.wg-resume--compact { padding: 11mm; font-size: 9.5pt; line-height: 1.3; }
.wg-resume--compact h1 { font-size: 17pt; }
.wg-resume--compact .wg-resume__section { margin-top: 2.5mm; }
.wg-resume--compact .wg-resume__item { margin-top: 1.5mm; }
.wg-resume--compact li { margin-top: 0.3mm; }

@page { size: A4; margin: 14mm; }
@media print {
  body * { visibility: hidden; }
  .wg-resume, .wg-resume * { visibility: visible; }
  .wg-resume { position: absolute; inset: 0 auto auto 0; width: 100%; max-width: none; margin: 0; padding: 0; }
}
`;
