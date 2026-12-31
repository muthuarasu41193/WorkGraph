"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { createHumanGate } from "@/lib/visits/human";

type View = { path: string; entry: boolean };

function post(view: View): void {
  fetch("/api/visit", {
    method: "POST",
    keepalive: true,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(view),
  }).catch(() => {
    // Counting is best effort; a blocked request must never disturb the page.
  });
}

/**
 * Counts page views for the admin dashboard, only once a person has interacted with the page. No cookie,
 * no browser storage, no identifier: it sends the path, and whether this page load came from outside the
 * site (which counts as one visit).
 */
export function VisitBeacon() {
  const pathname = usePathname();
  const last = useRef<string | null>(null);
  const gate = useRef<ReturnType<typeof createHumanGate<View>> | null>(null);

  useEffect(() => {
    if (!pathname || last.current === pathname) return;
    const firstLoad = last.current === null;
    last.current = pathname;
    const load = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const fresh = !load || load.type === "navigate";
    const entry = firstLoad && fresh && !document.referrer.startsWith(`${window.location.origin}/`);
    gate.current ??= createHumanGate<View>({ target: window, webdriver: navigator.webdriver === true, send: post });
    gate.current.count({ path: pathname, entry });
  }, [pathname]);

  return null;
}
