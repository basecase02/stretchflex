import { BlogIndex } from "@/components/blog/blog-index";
import { POSTS, toCard } from "@/components/blog/posts";
import { Blocks } from "@/components/blocks";
import { SeoTags } from "@/components/seo-tags";
import { JsonLd } from "@/components/text";
import { BOOK_URL } from "@/content/site";
import { breadcrumbs, pageMetadata, seoFor, type SeoEntry } from "@/lib/seo";
import type { Metadata } from "next";
import Link from "next/link";

/** Posts per blog page; the newest post is shown large on page 1. */
export const PER_PAGE = 12;
export const PAGE_COUNT = Math.ceil(POSTS.length / PER_PAGE);

const pagePath = (page: number) => (page === 1 ? "/blog" : `/blog/page/${page}`);

/** The studio's journal on Blogger, linked from the line under the posts on /blog. */
const JOURNAL_URL = "https://stretchflexperth.blogspot.com/";

/**
 * The blog's SEO: /blog exactly as live. The live site has no real page 2, 3, …
 * (WordPress shows every post on /blog), so ours follow Yoast's own format for
 * numbered pages, each pointing to itself.
 */
function blogSeo(page: number): SeoEntry {
  const blog = seoFor("/blog");
  if (page === 1) return blog;
  const title = `Blog Page ${page} of ${PAGE_COUNT} - Assisted Stretching Perth | StretchFLEX`;
  return { ...blog, title, ogTitle: title, canonical: pagePath(page), ogUrl: pagePath(page), schema: breadcrumbs(pagePath(page), [{ label: "Blog", href: "/blog" }], `Page ${page}`) };
}

export function blogMetadata(page: number): Metadata {
  return pageMetadata(blogSeo(page), pagePath(page));
}

/** One page of the blog: a short band with the page's H1, that page's posts, page links and search. */
export function BlogListing({ page }: { page: number }) {
  const seo = blogSeo(page);
  const posts = POSTS.slice((page - 1) * PER_PAGE, page * PER_PAGE).map(toCard);
  return (
    <>
      <SeoTags entry={seo} path={pagePath(page)} />
      {seo.schema ? <JsonLd data={seo.schema} /> : null}
      {/* A short band, not a whole screen with a photo: the posts start right under it (the user's word,
          26 December 2026). The page's H1 and its line are as they were; styles in src/styles/blog.css. */}
      <section className="hero hero--page hero--solo blog-hero panel">
        <div className="hero__card">
          <nav className="crumbs caps" aria-label="Breadcrumb">
            <ol>
              <li>
                <Link href="/">Home</Link>
              </li>
              {page > 1 ? (
                <li>
                  <Link href="/blog">Blog</Link>
                </li>
              ) : null}
            </ol>
          </nav>
          <h1 className="kicker hero__kicker">The StretchFLEX blog</h1>
          <p className="hero__title">
            {page > 1 ? (
              `Latest articles – Page ${page}`
            ) : (
              <>
                Move better. Recover better. <span className="hero__accent">Read better.</span>
              </>
            )}
          </p>
        </div>
      </section>
      <section className="blk blk--rose panel">
        <div className="wrap">
          <BlogIndex posts={posts} all={POSTS.map(toCard)} page={page} pageCount={PAGE_COUNT} />
          {/* The studio's journal on Blogger: the site's one link to it, on /blog only. A followed link (never nofollow), opened in a new tab. */}
          {page === 1 ? (
            <p className="blog__more">
              More guides for Perth workplaces and lifestyles: visit the{" "}
              <a href={JOURNAL_URL} target="_blank" rel="noopener">
                StretchFLEX Journal
              </a>
            </p>
          ) : null}
        </div>
      </section>
      <Blocks blocks={[{ type: "cta", title: "Ready to feel the difference for yourself?", hand: "feel", action: { label: "Book your session", href: BOOK_URL } }]} />
    </>
  );
}
