import type { MetadataRoute } from "next";
import { getSiteHost, siteUrl } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // One person's plan per address; nothing for a crawler and each view costs database reads.
      disallow: "/prep-pack/countdown",
    },
    sitemap: siteUrl("/sitemap.xml"),
    host: getSiteHost(),
  };
}
