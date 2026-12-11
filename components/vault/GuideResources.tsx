import type { ResourceLink } from "@/lib/vault/resources";

/** What a buyer gets beyond the written guide. */
export function GuideResources({ links }: { links: ResourceLink[] }) {
  if (links.length === 0) return null;

  return (
    <section aria-labelledby="guide-resources" className="border-t border-hairline pt-4">
      <h3 id="guide-resources" className="text-role-card-title">
        Videos and files from the seller
      </h3>
      <ul className="mt-2 space-y-1">
        {links.map((link) => (
          <li key={link.url}>
            <a href={link.url} target="_blank" rel="noopener noreferrer nofollow" className="text-accent underline">
              {link.title}
            </a>{" "}
            <span className="text-role-caption text-ink-muted">{new URL(link.url).hostname}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-role-caption text-ink-muted">
        The seller added these links. WorkGraph has not checked them.
      </p>
    </section>
  );
}
