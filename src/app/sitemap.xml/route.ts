import { pageUrls, postUrls, urlset } from "@/lib/sitemaps";

export const dynamic = "force-static";

/**
 * /sitemap.xml: every page and post in one file, the address robots.txt names
 * (SEO audit, 6 December 2026). /sitemap_index.xml and its two parts stay
 * for crawlers that already know them.
 */
export function GET() {
  return urlset([...pageUrls(), ...postUrls()]);
}
