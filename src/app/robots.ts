import type { MetadataRoute } from "next";
import { SITE_URL } from "@/content/site";

export const dynamic = "force-static";

/**
 * robots.txt, as the SEO audit sets it out (6 December 2026, section 2.3):
 * - no Crawl-delay (Bing honours it, and Bing's index feeds ChatGPT search and Copilot)
 * - the AI search crawlers named and allowed; a crawler named in its own group
 *   ignores the "*" group, so they get the same rules
 * - booking links with a session (/book-your-session?session=…) kept out, in
 *   place of the old "Disallow: /*?"
 * - the sitemap at /sitemap.xml, the full list of the site's pages and posts
 */
const RULES = {
  allow: "/",
  disallow: ["/calendar/action*", "/events/action*", "/cdn-cgi/", "/book-your-session?*"],
};

const AI_SEARCH = ["OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "ClaudeBot", "Google-Extended", "Bingbot"];

export default function robots(): MetadataRoute.Robots {
  if (process.env.NEXT_PUBLIC_SITE_ENV === "test") return { rules: [{ userAgent: "*", disallow: "/" }] };
  return {
    rules: [
      { userAgent: "*", ...RULES },
      { userAgent: AI_SEARCH, ...RULES },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
