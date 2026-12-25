"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MAX_RESOURCES, type ResourceLink } from "@/lib/vault/resources";

/** The seller's buyer-only links. Saves when a field is left or a link is removed. */
export function ResourceLinksEditor({
  links,
  onChange,
  ensureDraft,
}: {
  links: ResourceLink[];
  onChange: (links: ResourceLink[]) => void;
  ensureDraft: () => Promise<string>;
}) {
  const [status, setStatus] = useState("");

  async function save(next: ResourceLink[]) {
    const filled = next.filter((link) => link.title.trim() || link.url.trim());
    try {
      const id = await ensureDraft();
      const res = await fetch(`/api/vault/experiences/${id}/resources`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ links: filled }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error ?? "Could not save your links.");
      setStatus("Links saved.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not save your links.");
    }
  }

  const update = (index: number, patch: Partial<ResourceLink>) =>
    onChange(links.map((link, i) => (i === index ? { ...link, ...patch } : link)));

  return (
    <fieldset className="space-y-3 rounded-card border border-hairline p-4">
      <legend className="px-1 text-role-body font-semibold">Videos and files for buyers</legend>
      <p className="text-role-body text-ink-muted">
        Link your videos, documents or other detailed guides (YouTube, Drive and so on). Only people who buy this guide
        see them. Check that your link&apos;s sharing setting lets them open it, and share only material you made or may
        share.
      </p>
      {links.map((link, index) => (
        <div key={index} className="grid gap-2 sm:grid-cols-[1fr_1.5fr_auto]">
          <Input
            aria-label={`Link ${index + 1} title`}
            placeholder="Title"
            maxLength={120}
            value={link.title}
            onChange={(event) => update(index, { title: event.target.value })}
            onBlur={() => void save(links)}
          />
          <Input
            aria-label={`Link ${index + 1} address`}
            placeholder="https://"
            type="url"
            maxLength={2000}
            value={link.url}
            onChange={(event) => update(index, { url: event.target.value })}
            onBlur={() => void save(links)}
          />
          <Button
            type="button"
            variant="outline"
            aria-label={`Remove link ${index + 1}`}
            onClick={() => {
              const next = links.filter((_, i) => i !== index);
              onChange(next);
              void save(next);
            }}
          >
            Remove
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        disabled={links.length >= MAX_RESOURCES}
        onClick={() => onChange([...links, { title: "", url: "" }])}
      >
        Add link
      </Button>
      <p role="status" className="text-role-caption text-ink-muted">
        {status}
      </p>
    </fieldset>
  );
}
