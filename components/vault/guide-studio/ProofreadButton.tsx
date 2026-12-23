"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";

/** Shows the AI suggestion beside the text; nothing changes until the seller accepts it. */
export function ProofreadButton({ text, onAccept }: { text: string; onAccept: (text: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [suggestion, setSuggestion] = useState<{ from: string; to: string } | null>(null);
  const [message, setMessage] = useState("");

  async function proofread() {
    setBusy(true);
    setMessage("");
    setSuggestion(null);
    try {
      const res = await fetch("/api/vault/proofread", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = (await res.json()) as { ok?: boolean; text?: string; error?: string };
      if (!data.ok || !data.text) setMessage(data.error ?? "Could not proofread just now.");
      else if (data.text === text.trim()) setMessage("No changes suggested.");
      else setSuggestion({ from: text, to: data.text });
    } catch {
      setMessage("Could not proofread just now.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button type="button" variant="ghost" size="sm" disabled={busy || !text.trim()} onClick={() => void proofread()}>
        {busy ? "Proofreading…" : "Proofread"}
      </Button>
      <p className="text-xs text-muted-foreground" role="status">
        {message}
      </p>
      {suggestion && suggestion.from === text ? (
        <div className="space-y-2 rounded-lg border p-3">
          <p className="whitespace-pre-wrap text-sm">{suggestion.to}</p>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              onAccept(suggestion.to);
              setSuggestion(null);
            }}
          >
            Use this
          </Button>
        </div>
      ) : null}
    </div>
  );
}
