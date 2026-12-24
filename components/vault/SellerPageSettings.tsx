"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import CopyShareLink from "@/components/vault/CopyShareLink";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";
import { messages } from "@/lib/messages";
import { DISPLAY_NAME_MAX, displayNameProblem } from "@/lib/vault/display-name";
import type { SellerProfile } from "@/lib/vault/seller-profile-store";
import { sellerPagePath } from "@/lib/vault/share-links";

const text = messages.vaultSellerPage;

export default function SellerPageSettings({
  profile,
  hasLiveGuide,
}: {
  profile: SellerProfile | null;
  hasLiveGuide: boolean;
}) {
  const [name, setName] = useState(profile?.displayName ?? "");
  const [show, setShow] = useState(profile?.showPage ?? false);
  /** The id of the page as last saved; null while it is off. */
  const [pageId, setPageId] = useState(profile?.showPage ? profile.publicId : null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    const problem = name.trim() ? displayNameProblem(name) : null;
    setError(problem ?? "");
    if (problem) return;
    setSaving(true);
    try {
      const res = await fetch("/api/vault/seller-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: name, showPage: show }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; displayName?: string; showPage?: boolean; publicId?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? text.tryAgain);
        return;
      }
      setName(data.displayName ?? "");
      setPageId(data.showPage ? (data.publicId ?? null) : null);
      toast({ title: text.saved, variant: "success" });
    } catch {
      toast({ title: text.saveFailed, description: text.tryAgain, variant: "error" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{text.settingsTitle}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="max-w-[65ch] text-muted-foreground">{text.settingsWhy}</p>
        <form onSubmit={save} className="space-y-3" noValidate>
          <div className="max-w-sm space-y-1">
            <Label htmlFor="seller-display-name">{text.nameLabel}</Label>
            <Input
              id="seller-display-name"
              value={name}
              maxLength={DISPLAY_NAME_MAX}
              autoComplete="off"
              aria-invalid={error ? true : undefined}
              aria-describedby="seller-display-name-help"
              onChange={(event) => setName(event.target.value)}
            />
            <p id="seller-display-name-help" className="text-xs text-muted-foreground">
              {text.nameHint}
            </p>
            {error ? (
              <p role="alert" className="text-xs text-destructive">
                {error}
              </p>
            ) : null}
          </div>
          <label className="flex min-h-11 max-w-[65ch] items-start gap-2">
            <input type="checkbox" className="mt-1" checked={show} onChange={(event) => setShow(event.target.checked)} />
            <span>{text.showLabel}</span>
          </label>
          <Button type="submit" variant="outline" disabled={saving}>
            {saving ? text.saving : text.save}
          </Button>
        </form>
        {pageId && hasLiveGuide ? (
          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-3">
            <Link href={sellerPagePath(pageId)} className="inline-flex min-h-11 items-center text-primary underline underline-offset-4">
              {text.openPage}
            </Link>
            <CopyShareLink path={sellerPagePath(pageId)} label={text.copyPageLink} />
          </div>
        ) : null}
        {pageId && !hasLiveGuide ? <p className="border-t border-line pt-3">{text.needsGuide}</p> : null}
      </CardContent>
    </Card>
  );
}
