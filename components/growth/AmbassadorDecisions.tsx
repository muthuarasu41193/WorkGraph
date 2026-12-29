"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";

export type AmbassadorListItem = { userId: string; college: string; code: string; status: string; referrals: number };

export function AmbassadorDecisions({ items }: { items: AmbassadorListItem[] }) {
  const [rows, setRows] = useState(items);
  const [error, setError] = useState<string | null>(null);

  async function decide(userId: string, decision: "approved" | "rejected") {
    setError(null);
    const response = await fetch("/api/admin/ambassadors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, decision }),
    }).catch(() => null);
    if (response?.ok) setRows((current) => current.map((row) => (row.userId === userId ? { ...row, status: decision } : row)));
    else setError("Could not save that decision.");
  }

  if (rows.length === 0) return <p className="text-sm text-muted-foreground">No applications yet.</p>;
  return (
    <div className="space-y-3">
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      <ul className="space-y-2">
        {rows.map((row) => (
          <li key={row.userId} className="flex flex-wrap items-center gap-3 border-b border-hairline py-3 text-sm last:border-0">
            <span className="font-medium">{row.college}</span>
            <span className="text-muted-foreground">{row.status}{row.status === "approved" ? ` · ${row.referrals} sign-ups · ${row.code}` : ""}</span>
            {row.status === "pending" ? (
              <span className="ml-auto flex gap-2">
                <Button size="sm" onClick={() => decide(row.userId, "approved")}>Approve</Button>
                <Button size="sm" variant="outline" onClick={() => decide(row.userId, "rejected")}>Reject</Button>
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
