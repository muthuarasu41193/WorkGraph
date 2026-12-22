import type { MetadataRoute } from "next";
import { getSiteHost, siteUrl } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // One person's plan per address; nothing for a crawler and each view costs database reads.
      // The rest are private, one-person or action links with nothing to index.
      disallow: [
        "/prep-pack/countdown",
        "/api/",
        "/admin",
        "/unsubscribe/",
        "/r/",
        "/interview-vault/dashboard",
        "/interview-vault/saved",
        "/interview-vault/ambassador",
        "/interview-vault/takedown",
        "/interview-vault/debrief",
      ],
    },
    sitemap: siteUrl("/sitemap.xml"),
    host: getSiteHost(),
  };
}
