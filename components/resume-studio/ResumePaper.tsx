import { formatDateRange } from "../../lib/resume-studio/format-date";
import { RESUME_PAPER_CSS } from "../../lib/resume-studio/paper-css";
import { isSafeLink, type ResumeDocument, type ResumeItem, type ResumeSection, type TemplateId } from "../../lib/resume-studio/schema";

type Props = { doc: ResumeDocument; templateId: TemplateId };

const hasContent = (item: ResumeItem) =>
  Boolean(item.heading || item.subheading || item.start || item.end || item.current || item.bullets.length || item.tags.length);

function Bullets({ item }: { item: ResumeItem }) {
  if (item.bullets.length === 0) return null;
  return (
    <ul>
      {item.bullets.map((bullet) => (
        <li key={bullet.id}>{bullet.text}</li>
      ))}
    </ul>
  );
}

function SummaryBody({ items }: { items: ResumeItem[] }) {
  return (
    <>
      {items.flatMap((item) => item.bullets).map((bullet) => (
        <p key={bullet.id}>{bullet.text}</p>
      ))}
    </>
  );
}

function ItemBlock({ item }: { item: ResumeItem }) {
  const dates = formatDateRange(item.start, item.end, item.current);
  return (
    <div className="wg-resume__item">
      {(item.heading || dates) && (
        <div className="wg-resume__item-head">
          {item.heading && <h3>{item.heading}</h3>}
          {dates && <span className="wg-resume__dates">{dates}</span>}
        </div>
      )}
      {item.subheading && <p className="wg-resume__sub">{item.subheading}</p>}
      {item.tags.length > 0 && <p>{item.tags.join(", ")}</p>}
      <Bullets item={item} />
    </div>
  );
}

function SectionBlock({ section }: { section: ResumeSection }) {
  const items = section.items.filter(hasContent);
  return (
    <section className="wg-resume__section">
      <h2>{section.title}</h2>
      {section.type === "summary" ? (
        <SummaryBody items={items} />
      ) : (
        items.map((item) => <ItemBlock key={item.id} item={item} />)
      )}
    </section>
  );
}

function Contact({ header }: { header: ResumeDocument["header"] }) {
  const parts = [
    header.email && <a key="email" href={`mailto:${header.email}`}>{header.email}</a>,
    header.phone && <span key="phone">{header.phone}</span>,
    header.location && <span key="location">{header.location}</span>,
    ...header.links
      .filter((link) => isSafeLink(link.url))
      .map((link, index) => (
        <a key={`link-${index}`} href={link.url}>{link.url.replace(/^https?:\/\//, "")}</a>
      )),
  ].filter(Boolean);
  if (parts.length === 0) return null;
  return <div className="wg-resume__contact">{parts}</div>;
}

/** The resume as a plain, parseable document. It is the preview and the printed page. */
export function ResumePaper({ doc, templateId }: Props) {
  const visible = doc.sections.filter((section) => !section.hidden && section.items.some(hasContent));
  return (
    <article className={`wg-resume wg-resume--${templateId}`}>
      <style>{RESUME_PAPER_CSS}</style>
      <header className="wg-resume__header">
        {doc.header.name && <h1>{doc.header.name}</h1>}
        {doc.header.headline && <p className="wg-resume__headline">{doc.header.headline}</p>}
        <Contact header={doc.header} />
      </header>
      {visible.map((section) => (
        <SectionBlock key={section.id} section={section} />
      ))}
    </article>
  );
}
