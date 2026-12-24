import { PageContainer } from "@/components/ui/page-container";
import type { Metadata } from "next";

import { ReferenceGuides } from "@/components/vault/ReferenceGuides";

export const metadata: Metadata = {
  title: "Reference interview guides | WorkGraph",
  robots: { index: false, follow: true },
};

export default function ReferenceGuidesPage() {
  return (
    <PageContainer>
      <ReferenceGuides heading="h1" />
    </PageContainer>
  );
}
