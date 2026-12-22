"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";

/** Forgets the account's other browsers so this one can carry on. Allowed three times an hour. */
export function DeviceReset() {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  async function reset() {
    setState("busy");
    const response = await fetch("/api/devices/reset", { method: "POST" }).catch(() => null);
    setState(response?.ok ? "done" : "error");
    if (response?.ok) window.location.reload();
  }
  return (
    <div className="space-y-2">
      <Button type="button" variant="outline" disabled={state === "busy"} onClick={reset}>
        Forget my other browsers
      </Button>
      {state === "error" ? <p role="alert" className="text-sm text-destructive">That did not work. Try again shortly.</p> : null}
    </div>
  );
}
