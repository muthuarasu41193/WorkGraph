"use client";

import type { ReactNode } from "react";
import { LandingHeaderProvider, useLandingHeader } from "./LandingHeaderContext";

function HeaderSpacer() {
  const { headerOffset } = useLandingHeader();
  return <div aria-hidden style={{ height: headerOffset }} />;
}

export function SiteHeader({ children, hasAnnouncement }: { children: ReactNode; hasAnnouncement?: boolean }) {
  return (
    <LandingHeaderProvider hasAnnouncement={hasAnnouncement}>
      <header className="fixed inset-x-0 top-0 z-modal">{children}</header>
      <HeaderSpacer />
    </LandingHeaderProvider>
  );
}
