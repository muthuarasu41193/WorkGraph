"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Counts page views for the admin dashboard. No cookie, no browser storage, no identifier: it sends the
 * path, and whether this page load came from outside the site (which counts as one visit).
 */
export function VisitBeacon() {
  const pathname = usePathname();
  const last = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || last.current === pathname) return;
    const firstLoad = last.current === null;
    last.current = pathname;
    const load = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const fresh = !load || load.type === "navigate";
    const entry = firstLoad && fresh && !document.referrer.startsWith(`${window.location.origin}/`);
    fetch("/api/visit", {
      method: "POST",
      keepalive: true,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path: pathname, entry }),
    }).catch(() => {
      // Counting is best effort; a blocked request must never disturb the page.
    });
  }, [pathname]);

  return null;
}
