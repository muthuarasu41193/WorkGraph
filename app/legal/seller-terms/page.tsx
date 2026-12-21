import type { Metadata } from "next";

import { LegalDocument } from "@/components/legal/LegalDocument";
import { routeShareMetadata } from "@/lib/seo";
import { SELLER_TERMS, SELLER_TERMS_EFFECTIVE, SELLER_TERMS_VERSION } from "@/lib/vault/seller-terms";

const TITLE = "Seller Terms";
const DESCRIPTION = "The terms every Interview Vault seller accepts before publishing a guide.";
const share = routeShareMetadata("/legal/seller-terms");

export const metadata: Metadata = {
  title: `${TITLE} | WorkGraph`,
  description: DESCRIPTION,
  alternates: share.alternates,
  openGraph: { title: `${TITLE} | WorkGraph`, description: DESCRIPTION, url: share.openGraph?.url },
  twitter: { ...share.twitter, title: `${TITLE} | WorkGraph`, description: DESCRIPTION },
};

export default function SellerTermsPage() {
  return (
    <LegalDocument
      title={TITLE}
      draft={false}
      version={SELLER_TERMS_VERSION}
      lastUpdated={SELLER_TERMS_EFFECTIVE}
      sections={SELLER_TERMS.map((section) => ({
        id: section.id,
        title: section.title,
        content: (
          <ul className="list-disc space-y-2 pl-5">
            {section.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        ),
      }))}
    />
  );
}
