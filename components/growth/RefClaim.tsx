"use client";

import { useEffect } from "react";

/** Once a browser session, asks the server to count a referral link used before sign-up. Shows nothing. */
export function RefClaim() {
  useEffect(() => {
    try {
      if (sessionStorage.getItem("wg_ref_checked")) return;
      sessionStorage.setItem("wg_ref_checked", "1");
    } catch {
      return;
    }
    void fetch("/api/ambassador/claim", { method: "POST" }).catch(() => undefined);
  }, []);
  return null;
}
