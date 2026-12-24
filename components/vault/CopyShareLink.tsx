"use client";

import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { messages } from "@/lib/messages";

const text = messages.vaultSellerPage;

/** Copies the full address of a path on this site. */
export default function CopyShareLink({ path, label = text.copyGuideLink }: { path: string; label?: string }) {
  async function copy() {
    const url = `${window.location.origin}${path}`;
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: text.copied, variant: "success" });
    } catch {
      toast({ title: text.copyFailed, description: url, variant: "error" });
    }
  }

  return (
    <Button type="button" variant="outline" size="sm" onClick={() => void copy()}>
      {label}
    </Button>
  );
}
