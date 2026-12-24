import Link from "next/link";

import { REFERENCE_GUIDES, REFERENCE_NOTICE } from "@/lib/vault/reference-guides";

/** The example guides, always under their own heading with the notice. */
export function ReferenceGuides({ heading = "h2" }: { heading?: "h1" | "h2" }) {
  const Heading = heading;

  return (
    <section aria-labelledby="reference-guides">
      <Heading id="reference-guides" className="text-role-subheading">
        Reference guides
      </Heading>
      <p className="mt-1 text-role-body text-ink-muted">{REFERENCE_NOTICE}</p>
      <ul className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {REFERENCE_GUIDES.map((guide) => (
          <li key={guide.slug}>
            <Link
              href={`/interview-vault/reference/${guide.slug}`}
              className="flex h-full flex-col gap-2 rounded-card border border-hairline bg-surface-raised p-4 text-ink hover:border-accent hover:no-underline focus-visible:outline-2"
            >
              <span className="text-role-caption font-medium text-accent">Reference only · Free</span>
              <span className="text-role-card-title">{guide.role}</span>
              <span className="text-role-caption text-ink-muted">{guide.employer}</span>
              <span className="text-role-body text-ink-muted">{guide.summary}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
