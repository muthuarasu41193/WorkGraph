import {
  AlignmentType,
  BorderStyle,
  Document,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  WidthType,
  type IParagraphOptions,
} from "docx";

import { contactItems, inkOf, paragraphs, type LetterDocument, type TemplateId } from "./document";

/** Twentieths of a point. */
const GAP = 200;
const PAGE = { width: 11906, height: 16838 };
const MARGIN = 1020;
const SIDE_COLUMN = 2600;

const FONTS: Record<TemplateId, string> = {
  plain: "Calibri",
  ledger: "Georgia",
  letterhead: "Georgia",
  margin: "Calibri",
  accent: "Calibri",
};

/** One paragraph; single line breaks inside the text stay line breaks. */
function block(text: string, options: IParagraphOptions = {}): Paragraph {
  const children = text.split("\n").map((line, index) => new TextRun({ text: line, break: index === 0 ? 0 : 1 }));
  return new Paragraph({ spacing: { after: GAP }, ...options, children });
}

function sender({ templateId, header }: LetterDocument): Paragraph[] {
  const color = inkOf(header.ink).hex;
  const centered = templateId === "letterhead" ? AlignmentType.CENTER : AlignmentType.LEFT;
  const rule = { style: BorderStyle.SINGLE, size: 6, color, space: 4 };
  const contact = contactItems(header);

  const name = new Paragraph({
    alignment: centered,
    spacing: { after: 60 },
    border: templateId === "accent" ? { left: { ...rule, size: 36, space: 8 } } : undefined,
    children: [
      new TextRun({
        text: header.name.trim(),
        bold: templateId !== "letterhead",
        allCaps: templateId === "letterhead",
        color,
        size: templateId === "margin" ? 32 : 40,
      }),
    ],
  });

  const contactBorder =
    templateId === "ledger" ? { bottom: rule } : templateId === "letterhead" ? { top: rule, bottom: rule } : undefined;
  const details =
    templateId === "margin"
      ? contact.map((item) => new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: item, size: 18 })] }))
      : [
          new Paragraph({
            alignment: centered,
            spacing: { after: GAP * 2 },
            border: contactBorder,
            children: [new TextRun({ text: contact.join("  |  "), size: 18 })],
          }),
        ];

  return [name, ...details];
}

function letter({ header, body }: LetterDocument): Paragraph[] {
  return [header.date, header.recipient, ...paragraphs(body)]
    .map((text) => text.trim())
    .filter(Boolean)
    .map((text) => block(text));
}

/** The Margin template: sender in a narrow left cell, the letter on the right, no visible lines. */
function sideBySide(doc: LetterDocument): Table {
  const none = { style: BorderStyle.NONE, size: 0, color: "auto" };
  const borders = { top: none, bottom: none, left: none, right: none };
  const textWidth = PAGE.width - MARGIN * 2;
  const widths = [SIDE_COLUMN, textWidth - SIDE_COLUMN];
  const cell = (children: Paragraph[], index: number) =>
    new TableCell({
      borders,
      width: { size: widths[index], type: WidthType.DXA },
      margins: { right: index === 0 ? 240 : 0 },
      children,
    });

  return new Table({
    columnWidths: widths,
    layout: TableLayoutType.FIXED,
    width: { size: textWidth, type: WidthType.DXA },
    borders: { ...borders, insideHorizontal: none, insideVertical: none },
    rows: [new TableRow({ children: [cell(sender(doc), 0), cell(letter(doc), 1)] })],
  });
}

export function buildLetterDocx(doc: LetterDocument): Document {
  return new Document({
    styles: { default: { document: { run: { font: FONTS[doc.templateId], size: 22 } } } },
    sections: [
      {
        properties: {
          page: { size: PAGE, margin: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN } },
        },
        children: doc.templateId === "margin" ? [sideBySide(doc)] : [...sender(doc), ...letter(doc)],
      },
    ],
  });
}
