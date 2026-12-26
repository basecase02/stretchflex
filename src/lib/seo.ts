import type { Metadata } from "next";
import seo from "@/content/wp/seo.json";
import posts from "@/content/wp/posts.json";
import dims from "@/content/image-dims.json";
import { DESCRIPTIONS, PAGE_META } from "@/content/meta";
import { brand } from "@/lib/brand";
import { seo as deCompressionStackSeo } from "@/content/posts/de-compression-recovery-stack";
import { seo as classesVsOneOnOneSeo } from "@/content/posts/stretching-classes-perth-vs-assisted-stretching";
import { SITE_URL, SOCIAL } from "@/content/site";

/**
 * The live site's SEO, copied from what Yoast prints on each URL
 * (scripts/snapshot-live-seo.mjs). The rebuilt pages print the same tags:
 * title, description, robots, canonical, Open Graph, Twitter labels, author
 * and the schema graph.
 */

export type SeoImage = { url: string; width: number | null; height: number | null; type: string | null };

export type SeoEntry = {
  title: string;
  /** Null where the live page has no meta description (Google writes its own snippet). */
  description: string | null;
  robots: string | null;
  /** Path the canonical points to; null where Yoast prints none (pages kept out of search). */
  canonical: string | null;
  ogLocale: string | null;
  ogType: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  ogUrl: string | null;
  ogSiteName: string | null;
  ogImage: SeoImage | null;
  /** The Facebook page, printed as article:publisher. */
  publisher: string | null;
  published: string | null;
  modified: string | null;
  author: string | null;
  /** A post's main topic and its tags, printed as article:section and article:tag (posts written for the new site). */
  section?: string;
  tags?: string[];
  /** Yoast's Twitter labels, e.g. ["Est. reading time", "3 minutes"]. */
  twitter: [string, string][];
  schema: object | null;
  /** The URL's entry in the live sitemap, or null if it isn't listed. */
  sitemap: { lastmod: string | null } | null;
};

export const SITE_NAME = "Assisted Stretching Perth | StretchFLEX";

/** The RSS links WordPress prints on every page. */
export const FEEDS = {
  "application/rss+xml": [
    { url: "/feed", title: `${SITE_NAME} » Feed` },
    { url: "/comments/feed", title: `${SITE_NAME} » Comments Feed` },
  ],
};

/** A test copy of the site (built with NEXT_PUBLIC_SITE_ENV=test): kept out of search engines and analytics. */
export const TEST_SITE = process.env.NEXT_PUBLIC_SITE_ENV === "test";

export const ROBOTS_INDEX = TEST_SITE ? "noindex, nofollow" : "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1";

/** The live snapshot, plus the SEO of posts written for the new site. */
const entries: Record<string, SeoEntry> = {
  ...(seo as unknown as Record<string, SeoEntry>),
  "/blogs/de-compression-recovery-stack-20-minutes-to-switch-off": deCompressionStackSeo,
  "/blogs/stretching-classes-perth-vs-assisted-stretching": classesVsOneOnOneSeo,
};

/* ───────── Real photos in place of the AI images ─────────
   A few live share images are AI-generated pictures (and one a table of
   device claims) that the rebuild has replaced with real photos. Their tags and schema point to the photo now
   on the page; everything else is exactly as it is live. */

/** WordPress serves "photo.jpg" and "photo-1024x765.jpg" as one picture. */
const imageKey = (url: string) => url.replace(/^https?:\/\/[^/]+/, "").replace(/-\d+x\d+(?=\.\w+$)/, "");

const TYPES: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

function localImage(src: string): SeoImage {
  const size = (dims as unknown as Record<string, [number, number]>)[src];
  return { url: src, width: size?.[0] ?? null, height: size?.[1] ?? null, type: TYPES[src.split(".").pop()!.toLowerCase()] ?? null };
}

const TEAM_PHOTO = localImage("/images/team/stretchflex-team-reception.jpg");

const REPLACED = new Map<string, SeoImage>([
  // Homepage and About: AI pictures, now the team photo at the front desk.
  [imageKey("/wp-content/uploads/2026/02/openart-image_-Cb-sXPh_1770269064583_raw.webp"), TEAM_PHOTO],
  [imageKey("/wp-content/uploads/2026/06/SF62.jpg"), TEAM_PHOTO],
  // Photobiotic Assisted Stretching: a "Clinical Specifications" table with device claims the TGA doesn't allow
  // ("Medical grade", "TGA Registered", "FDA Registered"), now the page's own photo (Developer Brief, A2).
  [imageKey("/wp-content/uploads/2026/04/stretchflex_clinical_specs_table.webp"), localImage("/wp-content/uploads/2026/06/StretchFLEX-123.webp")],
]);
// Blog posts whose AI cover was swapped for a real photo: the share image follows the cover.
for (const post of posts as { path: string; image: { src: string } }[]) {
  const live = entries[post.path]?.ogImage;
  if (live && imageKey(live.url) !== imageKey(post.image.src)) REPLACED.set(imageKey(live.url), localImage(post.image.src));
}

const replacement = (url: unknown) => (typeof url === "string" ? REPLACED.get(imageKey(url)) : undefined);

function withRealImages(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(withRealImages);
  if (node && typeof node === "object") {
    const record = node as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(record)) out[key] = withRealImages(value);
    // An image whose picture was replaced takes the new picture's size too.
    const swapped = record["@type"] === "ImageObject" ? replacement(record.url) : undefined;
    if (swapped) Object.assign(out, { width: swapped.width, height: swapped.height });
    return out;
  }
  const swapped = typeof node === "string" && /\.(jpe?g|png|webp)$/i.test(node) ? replacement(node) : undefined;
  return swapped ? `${SITE_URL}${swapped.url}` : node;
}

/* ───────── Blog author ─────────
   WordPress credits every post to "iqadvertising", the previous agency's
   login. The posts are credited to a named person instead (Developer Brief,
   C5): the author tag, the "Written by" label and, in the schema, Ray's Person
   in the sitewide graph (src/content/schema.ts). */

const OLD_AUTHOR = "iqadvertising";
const AUTHOR = "Ray Mancini";
const AUTHOR_NODE = { "@type": "Person", "@id": `${SITE_URL}/#ray-mancini`, name: AUTHOR, url: `${SITE_URL}/ray-mancini` };

function withAuthor(entry: SeoEntry): SeoEntry {
  if (entry.author !== OLD_AUTHOR) return entry;
  const graph = (entry.schema as { "@graph"?: Record<string, unknown>[] } | null)?.["@graph"];
  const schema = graph
    ? {
        ...entry.schema,
        "@graph": graph
          .filter((node) => !(node["@type"] === "Person" && node.name === OLD_AUTHOR))
          .map((node) => (node["@type"] === "Article" ? { ...node, author: AUTHOR_NODE } : node)),
      }
    : entry.schema;
  return {
    ...entry,
    author: AUTHOR,
    twitter: entry.twitter.map(([label, data]) => [label, data === OLD_AUTHOR ? AUTHOR : data]),
    schema,
  };
}

/* ───────── Brand spelling ─────────
   "StretchFLEX" in every title, description, Open Graph tag and schema name
   (src/lib/brand.ts); addresses and ids are left alone. */

function withBrand(node: unknown): unknown {
  if (typeof node === "string") return /^(https?:|\/)/.test(node) ? node : brand(node);
  if (Array.isArray(node)) return node.map(withBrand);
  if (node && typeof node === "object") {
    return Object.fromEntries(
      Object.entries(node as Record<string, unknown>).map(([key, value]) => [key, /^(url|@id|contentUrl|thumbnailUrl|item)$/.test(key) ? value : withBrand(value)]),
    );
  }
  return node;
}

/* ───────── One WebSite node ─────────
   The sitewide graph (src/content/schema.ts) describes the website as
   #website on every page, so the copy in each page's Yoast graph goes. */

function withoutWebsite(schema: object | null): object | null {
  const graph = (schema as { "@graph"?: Record<string, unknown>[] } | null)?.["@graph"];
  return graph ? { ...schema, "@graph": graph.filter((node) => node["@type"] !== "WebSite") } : schema;
}

/* ───────── Approved titles and descriptions ─────────
   The page's WebPage in the schema says the same as its tags (PAGE_META). */

function withMeta(schema: object | null, meta: { title: string; description: string }): object | null {
  const graph = (schema as { "@graph"?: Record<string, unknown>[] } | null)?.["@graph"];
  if (!graph) return schema;
  return {
    ...schema,
    "@graph": graph.map((node) => (node["@type"] === "WebPage" ? { ...node, name: meta.title, description: meta.description } : node)),
  };
}

/** Whether a live URL has an SEO snapshot. */
export function hasSeo(path: string): boolean {
  return path in entries;
}

/** Every live URL in the snapshot. */
export function seoPaths(): string[] {
  return Object.keys(entries);
}

/**
 * The live SEO of a URL. A page that moved keeps it, with the old address and
 * name swapped for the new ones: rename [["biljana-stojanovic", "biljana-mancini"], …].
 */
export function seoFor(path: string, rename: [string, string][] = []): SeoEntry {
  const entry = entries[path];
  if (!entry) throw new Error(`No SEO snapshot for ${path}`);
  const renamed = withAuthor(
    rename.length ? JSON.parse(rename.reduce((text, [from, to]) => text.replaceAll(from, to), JSON.stringify(entry))) : entry,
  );
  const meta = PAGE_META[path];
  const description = meta?.description ?? DESCRIPTIONS[path];
  const schema = renamed.schema ? (withBrand(withoutWebsite(withRealImages(renamed.schema) as object)) as object) : null;
  return {
    ...renamed,
    title: meta?.title ?? brand(renamed.title),
    description: description ?? (renamed.description && brand(renamed.description)),
    ogLocale: "en_AU",
    ogTitle: meta?.title ?? (renamed.ogTitle && brand(renamed.ogTitle)),
    ogDescription: description ?? (renamed.ogDescription && brand(renamed.ogDescription)),
    ogSiteName: renamed.ogSiteName && brand(renamed.ogSiteName),
    ogImage: renamed.ogImage ? (replacement(renamed.ogImage.url) ?? renamed.ogImage) : null,
    schema: meta ? withMeta(schema, meta) : schema,
  };
}

/**
 * Next.js metadata for the tags it prints well: title, description, robots,
 * author, canonical, the RSS links and Yoast's Twitter labels. The Open Graph
 * tags are printed by <SeoTags> in Yoast's order instead: given Open Graph
 * metadata, Next.js would also add twitter:title and twitter:image, which the
 * live site doesn't have.
 */
export function pageMetadata(entry: SeoEntry, path: string): Metadata {
  // Next.js drops the homepage's trailing slash ("https://stretchflex.au/"),
  // so <SeoTags> prints that canonical.
  const home = path === "/";
  const labels = entry.twitter.flatMap(([label, data], i) => [
    [`twitter:label${i + 1}`, label],
    [`twitter:data${i + 1}`, data],
  ]);
  return {
    title: { absolute: entry.title },
    description: entry.description,
    robots: TEST_SITE ? "noindex, nofollow" : entry.robots,
    authors: entry.author ? [{ name: entry.author }] : null,
    alternates: { ...(entry.canonical && !home ? { canonical: entry.canonical } : {}), types: FEEDS },
    other: {
      "twitter:card": "summary_large_image",
      // The same words as the meta description (Developer Brief, part B).
      ...(entry.description ? { "twitter:description": entry.description } : {}),
      ...Object.fromEntries(labels),
    },
  };
}

/** A page's trail for search, e.g. Home > Our Packages > De-Compression Recovery Stack. */
export function breadcrumbs(path: string, trail: { label: string; href: string }[], name: string) {
  const items = [{ label: "Home", href: "/" }, ...trail].map(({ label, href }, i) => ({
    "@type": "ListItem",
    position: i + 1,
    name: label,
    item: `${SITE_URL}${href}`,
  }));
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        "@id": `${SITE_URL}${path}#breadcrumb`,
        itemListElement: [...items, { "@type": "ListItem", position: items.length + 1, name }],
      },
    ],
  };
}

/** SEO for a page the live site doesn't have, in the same format as the live pages. */
export function newPageEntry(
  path: string,
  seo: { title: string; description?: string; ogTitle?: string; ogDescription?: string; image?: string },
  noindex = false,
): SeoEntry {
  return {
    title: seo.title,
    description: seo.description ?? null,
    robots: noindex ? "noindex, nofollow" : ROBOTS_INDEX,
    canonical: noindex ? null : path,
    ogLocale: "en_AU",
    ogType: "article",
    ogTitle: seo.ogTitle ?? seo.title,
    ogDescription: seo.ogDescription ?? seo.description ?? null,
    ogUrl: path,
    ogSiteName: SITE_NAME,
    ogImage: seo.image ? localImage(seo.image) : TEAM_PHOTO,
    publisher: SOCIAL.facebook,
    published: null,
    modified: null,
    author: null,
    twitter: [],
    schema: null,
    sitemap: null,
  };
}
