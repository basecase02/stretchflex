/**
 * Old addresses that keep working, with a 301 as WordPress sends, so their
 * rankings and links pass to the new page.
 *
 * The site is static files on S3 behind CloudFront, so these run at the edge
 * (infra/build-edge.mjs writes them into the CloudFront function). `next dev`
 * uses the same list through next.config.ts.
 */

/** Exact paths. */
export const MOVED = {
  // Pages renamed or removed in the rebuild.
  "/biljana-stojanovic": "/biljana-mancini",
  "/alan-chapman": "/about",
  "/dr-joe-kosterich": "/about",
  "/our-packages/rapid-rejuvenation": "/our-packages/de-compression-recovery-stack",
  // The Goodlife Brookfield offer ended (Developer Brief, C4).
  "/goodlife": "/first-time-visitors",
  "/stretchflex-goodlife": "/first-time-visitors",
  "/our-packages/red-light-therapy-benefits": "/our-packages/red-light-therapy-perth",
  // Redirects the live site already has (WordPress's Redirection plugin).
  "/blogs/assisted-stretching-perth-2": "/blogs/assisted-stretching-perth",
  // The SEO audit's 301 map (6 December 2026, section 3.2): duplicate and competing posts.
  "/blogs/assisted-stretching-for-lower-back-pain-perth-2": "/blogs/assisted-stretching-for-lower-back-pain-perth",
  "/blogs/assisted-stretching-perth-lower-back-stiffness": "/blogs/assisted-stretching-for-lower-back-pain-perth",
  "/blogs/assisted-stretching-vs-massage-perth-2": "/blogs/assisted-stretching-vs-massage-perth",
  "/blogs/sports-recovery-stretching-perth-2": "/blogs/sports-stretching-perth-recovery-performance",
  // The De-Compression article's slug as written in the client's doc; posts live under /blogs.
  "/blog/de-compression-recovery-stack-20-minutes-to-switch-off": "/blogs/de-compression-recovery-stack-20-minutes-to-switch-off",
  "/blogs": "/blog",
  // The studio's own page of unfinished bookings, made by the gift API (api/gift/unfinished-page.ts). Not a page of the site, and linked nowhere.
  "/unfinished-bookings": "/api/gift/unfinished",
};

/**
 * WordPress archive pages (all kept out of search on the live site) go to the
 * blog: /2025, /2025/06, /2025/06/14, /category/..., /author/...
 */
export const ARCHIVES = ["^/\\d{4}(/\\d{2}(/\\d{2})?)?$", "^/category(/.*)?$", "^/author(/.*)?$"];
export const ARCHIVE_TARGET = "/blog";
