/** The shape of a cover letter on screen, in print, in Word and in plain text. */

export const TEMPLATES = [
  { id: "plain", name: "Plain", hint: "No decoration. Safest for applicant tracking systems." },
  { id: "ledger", name: "Ledger", hint: "Serif, with one thin rule under your name." },
  { id: "letterhead", name: "Letterhead", hint: "Centered name and contact line." },
  { id: "margin", name: "Margin", hint: "Contact details in a narrow left column." },
  { id: "accent", name: "Accent", hint: "A short color rule above your name." },
] as const;

export type TemplateId = (typeof TEMPLATES)[number]["id"];

/** `css` is what the page shows; `hex` is the same color for Word, which needs RRGGBB. */
export const INKS = [
  { id: "black", name: "Black", css: "black", hex: "000000" },
  { id: "navy", name: "Navy", css: "midnightblue", hex: "191970" },
  { id: "burgundy", name: "Burgundy", css: "maroon", hex: "800000" },
  { id: "slate", name: "Slate", css: "darkslategray", hex: "2F4F4F" },
] as const;

export type InkId = (typeof INKS)[number]["id"];

export type Contact = {
  name: string;
  email: string;
  phone: string;
  location: string;
  link: string;
};

export type LetterHeader = Contact & {
  date: string;
  recipient: string;
  ink: InkId;
};

export type LetterDocument = {
  templateId: TemplateId;
  header: LetterHeader;
  body: string;
};

export const HEADER_LIMITS = {
  name: 200,
  email: 254,
  phone: 40,
  location: 200,
  link: 500,
  date: 60,
  recipient: 600,
} as const;

export function inkOf(id: string) {
  return INKS.find((ink) => ink.id === id) ?? INKS[0];
}

export function defaultHeader(contact: Partial<Contact>, company: string, now: Date): LetterHeader {
  return {
    name: contact.name?.trim() ?? "",
    email: contact.email?.trim() ?? "",
    phone: contact.phone?.trim() ?? "",
    location: contact.location?.trim() ?? "",
    link: contact.link?.trim() ?? "",
    date: now.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }),
    recipient: ["Hiring Manager", company.trim()].filter(Boolean).join("\n"),
    ink: "black",
  };
}

export function parseTemplateId(value: unknown): TemplateId {
  return TEMPLATES.find((template) => template.id === value)?.id ?? "plain";
}

/** Reads a stored header. Anything missing or of the wrong type keeps the fallback. */
export function parseHeader(value: unknown, fallback: LetterHeader): LetterHeader {
  const stored = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const text = (key: keyof typeof HEADER_LIMITS) => {
    const found = stored[key];
    return typeof found === "string" ? found.slice(0, HEADER_LIMITS[key]) : fallback[key];
  };
  return {
    name: text("name"),
    email: text("email"),
    phone: text("phone"),
    location: text("location"),
    link: text("link"),
    date: text("date"),
    recipient: text("recipient"),
    ink: INKS.find((ink) => ink.id === stored.ink)?.id ?? fallback.ink,
  };
}

export function paragraphs(body: string): string[] {
  return body
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean);
}

export function contactItems(header: LetterHeader): string[] {
  return [header.email, header.phone, header.location, header.link].map((item) => item.trim()).filter(Boolean);
}

export function toPlainText(doc: LetterDocument): string {
  const { header } = doc;
  const sender = [header.name.trim(), contactItems(header).join(" | ")].filter(Boolean).join("\n");
  const blocks = [sender, header.date.trim(), header.recipient.trim(), ...paragraphs(doc.body)];
  return `${blocks.filter(Boolean).join("\n\n")}\n`;
}

export function letterFileName(name: string, company: string, extension: "docx" | "txt" | "pdf"): string {
  const stem = ["Cover letter", name, company]
    .join(" ")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
  return `${stem}.${extension}`;
}
