import { execFileSync } from "node:child_process";
import { PAGES } from "@/content/pages";
import { SITE_URL } from "@/content/site";
import { POSTS } from "@/components/blog/posts";
import { hasSeo, seoFor, type SeoEntry } from "@/lib/seo";

/**
 * The sitemaps, at the addresses Yoast uses on the live site (Google already
 * knows them): /sitemap_index.xml lists /post-sitemap.xml and
 * /page-sitemap.xml. A post's date is its own; a page's is the day its content
 * was last committed (Developer Brief, C3: real dates), or its live date if
 * that is later. Pages kept out of search are left out, as Yoast does.
 */

type Url = { path: string; lastmod: string; image: string | null };

/** Used only when neither the live site nor git knows: the day the client's new content went in. */
const NEW_CONTENT = "2026-11-14T00:00:00+08:00";

/** Where a page's words are, when not (only) in src/content/pages/<last part of its path>. */
const SOURCES: Record<string, string[]> = {
  "/": ["src/app/page.tsx", "src/components/sections.tsx"],
  "/blog": ["src/components/blog/blog-listing.tsx"],
  "/our-packages": ["src/content/pages/our-packages.tsx", "src/components/pages/packages"],
  "/first-time-visitors/intro-offer": ["src/content/pages/intro-offer.tsx", "src/components/pages/intro"],
  "/gift-certificates": ["src/content/pages/gift-certificates.tsx", "src/components/gift/gift-sections.tsx"],
};

/** When a page's content was last committed, in Perth time; null outside a git checkout. */
function committed(path: string): string | null {
  const name = path.split("/").pop();
  const files = SOURCES[path] ?? [`src/content/pages/${name}.ts`, `src/content/pages/${name}.tsx`];
  try {
    const seconds = execFileSync("git", ["log", "-1", "--format=%ct", "--", ...files], { encoding: "utf8" }).trim();
    return seconds ? new Date(Number(seconds) * 1000 + 8 * 3_600_000).toISOString().replace(/\.\d+Z$/, "+08:00") : null;
  } catch {
    return null;
  }
}

const later = (a: string, b: string) => (Date.parse(b) > Date.parse(a) ? b : a);

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const liveDate = (entry: SeoEntry | null) => entry?.sitemap?.lastmod ?? entry?.modified ?? null;

function url(path: string, entry: SeoEntry | null, changed: string | null = null): Url {
  const live = liveDate(entry);
  return { path, lastmod: live && changed ? later(live, changed) : (changed ?? live ?? NEW_CONTENT), image: entry?.ogImage?.url ?? null };
}

const byDate = (a: Url, b: Url) => Date.parse(a.lastmod) - Date.parse(b.lastmod);

export function pageUrls(): Url[] {
  const pages = (Object.keys(PAGES) as (keyof typeof PAGES)[])
    .filter((path) => !PAGES[path].noindex)
    .map((path) => {
      const content = PAGES[path];
      const source = content.seoFrom ?? path;
      return url(path, hasSeo(source) ? seoFor(source, content.seoRename) : null, committed(path));
    });
  // The homepage first, as Yoast lists it; then the pages, oldest change first.
  // The blog changes when a post does.
  const newestPost = postUrls().at(-1)?.lastmod ?? null;
  const blogPage = committed("/blog");
  const blog = url("/blog", seoFor("/blog"), newestPost && blogPage ? later(newestPost, blogPage) : newestPost);
  return [url("/", seoFor("/"), committed("/")), ...[...pages, blog].sort(byDate)];
}

export function postUrls(): Url[] {
  return POSTS.map((post) => url(post.path, seoFor(post.path))).sort(byDate);
}

export function urlset(urls: Url[]): Response {
  const body = urls
    .map(
      (u) =>
        `\t<url>\n\t\t<loc>${escape(SITE_URL + u.path)}</loc>\n\t\t<lastmod>${u.lastmod}</lastmod>\n` +
        (u.image ? `\t\t<image:image>\n\t\t\t<image:loc>${escape(new URL(u.image, SITE_URL).href)}</image:loc>\n\t\t</image:image>\n` : "") +
        `\t</url>`,
    )
    .join("\n");
  return xml(
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${body}\n</urlset>`,
  );
}

export function sitemapIndex(): Response {
  const newest = (urls: Url[]) => urls.map((u) => u.lastmod).reduce(later);
  const entries = [
    ["/post-sitemap.xml", newest(postUrls())],
    ["/page-sitemap.xml", newest(pageUrls())],
  ]
    .map(([path, date]) => `\t<sitemap>\n\t\t<loc>${SITE_URL}${path}</loc>\n\t\t<lastmod>${date}</lastmod>\n\t</sitemap>`)
    .join("\n");
  return xml(`<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</sitemapindex>`);
}

function xml(body: string): Response {
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n${body}\n`, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
}
