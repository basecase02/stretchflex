import data from "@/content/wp/posts.json";
import { post as deCompressionStack } from "@/content/posts/de-compression-recovery-stack";
import { brand } from "@/lib/brand";
import { MOVED } from "../../../redirects.mjs";

/** A blog post as snapshotted from WordPress (see src/content/wp/posts.json). */
export type Post = {
  slug: string;
  path: string;
  title: string;
  date: string;
  modified: string;
  excerpt: string;
  minutes: number;
  image: { src: string; alt: string } | null;
  html: string;
  jsonLd: object[];
};

/** What a post card needs; no body, so it is cheap to send to the browser. */
export type PostCard = Pick<Post, "slug" | "path" | "title" | "date" | "excerpt" | "minutes" | "image">;

/** Old addresses that now redirect (redirects.mjs), e.g. the duplicate "-2" posts. */
const moved = MOVED as Record<string, string>;

/** A post's links to a redirected post go straight to where it redirects; its title spells the brand StretchFLEX. */
const withCurrentLinks = (post: Post): Post => ({
  ...post,
  title: brand(post.title),
  html: post.html.replace(/href="(\/blogs\/[^"#?]+)/g, (match, path: string) => (moved[path] ? `href="${moved[path]}` : match)),
});

/** Posts written for the new site (not in the WordPress snapshot). */
const NEW_POSTS: Post[] = [deCompressionStack];

/** Every post, newest first, without the ones that now redirect. */
export const POSTS = [...(data as Post[]), ...NEW_POSTS]
  .filter((post) => !moved[post.path])
  .map(withCurrentLinks)
  .sort((a, b) => b.date.localeCompare(a.date));

export const getPost = (slug: string) => POSTS.find((post) => post.slug === slug);

export const toCard = ({ slug, path, title, date, excerpt, minutes, image }: Post): PostCard => ({
  slug,
  path,
  title,
  date,
  excerpt,
  minutes,
  image,
});

/**
 * WordPress stores the site's local time without a zone, so the date is read
 * and printed as-is (UTC both ways) and never shifts a day.
 */
export function formatDate(date: string) {
  // Printed as on the live blog, e.g. "August 17, 2026".
  return new Intl.DateTimeFormat("en-US", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}Z`));
}
