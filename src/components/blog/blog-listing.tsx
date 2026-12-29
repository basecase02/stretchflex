import "@/styles/home.css";
import "@/styles/look-blocks.css";
import "@/styles/look-blog.css";
import { BlogIndex } from "@/components/blog/blog-index";
import { POSTS, toCard } from "@/components/blog/posts";
import { Blocks } from "@/components/blocks";
import { SeoTags } from "@/components/seo-tags";
import { JsonLd } from "@/components/text";
import { BOOK_URL } from "@/content/site";
import { breadcrumbs, pageMetadata, seoFor, type SeoEntry } from "@/lib/seo";
import type { Metadata } from "next";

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

/** One page of the blog: that page's posts, page links and search. */
export function BlogListing({ page }: { page: number }) {
  const seo = blogSeo(page);
  const posts = POSTS.slice((page - 1) * PER_PAGE, page * PER_PAGE).map(toCard);
  return (
    // The home page's look (src/styles/look-blog.css): the wrapper only, the page's words and links are as they were.
    <div className="hm hm-pg">
      <SeoTags entry={seo} path={pagePath(page)} />
      {seo.schema ? <JsonLd data={seo.schema} /> : null}
      <section className="blk blk--rose panel">
        <div className="wrap">
          {/* The band over the posts ("The StretchFLEX blog", "Move better. Recover better. Read better." and its
              trail back to Home) was taken out at the user's word, 29 December 2026: the page starts at "Latest
              articles". The page's H1 stays for Google and screen readers, out of sight. */}
          <h1 className="sr-only">The StretchFLEX blog</h1>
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
    </div>
  );
}
