import type { Metadata } from "next";

import { ReferenceGuides } from "@/components/vault/ReferenceGuides";

export const metadata: Metadata = {
  title: "Reference interview guides | WorkGraph",
  robots: { index: false, follow: true },
};

export default function ReferenceGuidesPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8">
      <ReferenceGuides heading="h1" />
    </div>
  );
}
