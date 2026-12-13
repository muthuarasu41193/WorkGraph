"use client";

import dynamic from "next/dynamic";

import { FeedbackLink } from "@/components/trust/FeedbackLink";
import { OptionalThirdPartyScripts } from "@/components/consent/OptionalThirdPartyScripts";

// These three animate with framer-motion. None is part of the page's content, so they load after it.
const ConsentManager = dynamic(() => import("@/components/consent/ConsentManager").then((m) => m.ConsentManager), { ssr: false });
const BackToTop = dynamic(() => import("@/components/ui/BackToTop").then((m) => m.BackToTop), { ssr: false });
const ScrollProgress = dynamic(() => import("@/components/ui/ScrollProgress").then((m) => m.ScrollProgress), { ssr: false });

export function PageShell() {
  return (
    <>
      <FeedbackLink />
      <ScrollProgress />
      <BackToTop />
      <ConsentManager />
      <OptionalThirdPartyScripts />
    </>
  );
}
