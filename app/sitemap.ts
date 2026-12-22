import type { MetadataRoute } from "next";
import { questionSitemapEntries } from "@/lib/growth/seo";
import { loadQuestionBank } from "@/lib/questions/server";
import { siteUrl } from "@/lib/site-url";

const PUBLIC_PATHS = [
  "/",
  "/waitlist",
  "/login",
  "/signup",
  "/create-profile",
  "/interview-vault",
  "/upload",
  "/legal/privacy",
  "/legal/terms",
  "/legal/cookies",
  "/legal/acceptable-use",
  "/legal/dpa",
  "/legal/seller-terms",
] as const;

// Read on request: a build has no database, so a prerendered copy would never list the questions.
export const dynamic = "force-dynamic";

const CACHE_MS = 3_600_000;
let cached: { at: number; entries: ReturnType<typeof questionSitemapEntries> } | null = null;

/** One database read an hour per server instance, however often crawlers ask. */
async function cachedEntries() {
  if (!cached || Date.now() - cached.at > CACHE_MS) {
    cached = { at: Date.now(), entries: questionSitemapEntries(await loadQuestionBank()) };
  }
  return cached.entries;
}

/** An empty or missing question bank adds nothing; the rest of the sitemap is unchanged. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const lastModified = new Date();
  const fixed: MetadataRoute.Sitemap = PUBLIC_PATHS.map((path, index) => ({
    url: siteUrl(path),
    lastModified,
    changeFrequency: path === "/" ? "weekly" : "monthly",
    priority: path === "/" ? 1 : index < 4 ? 0.8 : 0.6,
  }));
  const questions: MetadataRoute.Sitemap = (await cachedEntries()).map((entry) => ({
    url: siteUrl(entry.path),
    lastModified,
    changeFrequency: "weekly",
    priority: entry.priority,
  }));
  return [...fixed, ...questions];
}
