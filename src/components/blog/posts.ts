import data from "@/content/wp/posts.json";
import { post as deCompressionStack } from "@/content/posts/de-compression-recovery-stack";
import { post as classesVsOneOnOne } from "@/content/posts/stretching-classes-perth-vs-assisted-stretching";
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
  /** Who wrote it, shown under the title: "By Ray Mancini, Co-founder of StretchFLEX". Posts from WordPress show none. */
  author?: { name: string; role?: string; href?: string };
  html: string;
  jsonLd: object[];
};

/** What a post card needs; no body, so it is cheap to send to the browser. */
export type PostCard = Pick<Post, "slug" | "path" | "title" | "date" | "excerpt" | "minutes" | "image">;

/** Old addresses that now redirect (redirects.mjs), e.g. the duplicate "-2" posts. */
const moved = MOVED as Record<string, string>;

/** The page an old address ends up at, however many moves it took. */
const current = (path: string): string => (moved[path] ? current(moved[path]) : path);

/**
 * A post as the site prints it: links to an old address go straight to the
 * page it redirects to, and the brand is spelled StretchFLEX in the title,
 * text, alt text and structured data (src/lib/brand.ts leaves addresses alone).
 */
const asPrinted = (post: Post): Post => ({
  ...post,
  title: brand(post.title),
  excerpt: brand(post.excerpt),
  image: post.image && { ...post.image, alt: brand(post.image.alt) },
  html: brand(
    post.html.replace(
      /href="(?:https:\/\/(?:www\.)?stretchflex\.au)?(\/[^"#?]*?)\/?(?=["#?])/g,
      (match, path: string) => (moved[path] ? `href="${current(path)}` : match),
    ),
  ),
  jsonLd: JSON.parse(brand(JSON.stringify(post.jsonLd))),
});

/** Posts written for the new site (not in the WordPress snapshot). */
const NEW_POSTS: Post[] = [deCompressionStack, classesVsOneOnOne];

/** Every post, newest first, without the ones that now redirect. */
export const POSTS = [...(data as Post[]), ...NEW_POSTS]
  .filter((post) => !moved[post.path])
  .map(asPrinted)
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
