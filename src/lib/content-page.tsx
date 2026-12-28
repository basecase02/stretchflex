import type { Metadata } from "next";
import { Blocks } from "@/components/blocks";
import { BookingBar } from "@/components/booking-bar";
import { SeoTags } from "@/components/seo-tags";
import { bookActions, bookOptions, withSessionButtons } from "@/lib/booking";
import { JsonLd } from "@/components/text";
import { PAGES } from "@/content/pages";
import { serviceId } from "@/content/schema";
import { SESSIONS } from "@/content/site";
import { breadcrumbs, hasSeo, newPageEntry, pageMetadata, seoFor, type SeoEntry } from "@/lib/seo";
import type { PageContent } from "@/content/pages/types";

/**
 * A rebuilt WordPress page: the live page's SEO (title, description, robots,
 * canonical, Open Graph and structured data, exactly as Yoast prints them)
 * and its content as blocks from src/content/pages.
 *
 *   const { metadata, Page } = contentPage("/about");
 *   export { metadata };
 *   export default Page;
 */
export function contentPage(path: keyof typeof PAGES): { metadata: Metadata; Page: () => React.JSX.Element } {
  const content: PageContent = PAGES[path];
  const entry = seoOf(path, content);
  const options = content.sessions ? bookOptions(content.sessions) : null;
  // Service pages also describe their sessions for search (name, length, price, provider).
  const services = content.sessions && path.startsWith("/our-packages/") ? serviceData(content.sessions) : null;
  const blocks = options ? withSessionButtons(content.blocks, bookActions(options)) : content.blocks;

  const body = (
    <>
      <Blocks blocks={blocks} look={content.look} />
      {options ? <BookingBar title={content.bookingTitle ?? options[0].name} options={options} /> : null}
    </>
  );

  function Page() {
    return (
      <>
        <SeoTags entry={entry} path={path} />
        {entry.schema ? <JsonLd data={entry.schema} /> : null}
        {services ? <JsonLd data={services} /> : null}
        {content.look === "new" ? <div className="hm hm-pg">{body}</div> : body}
      </>
    );
  }

  return { metadata: pageMetadata(entry, path), Page };
}

/**
 * The sessions a page sells, for search. Each session is described once in
 * the sitewide graph (src/content/schema.ts: name, price, provider); the page
 * adds its own one-line description to that same node, by its @id.
 */
function serviceData(ids: string[]) {
  return {
    "@context": "https://schema.org",
    "@graph": ids.flatMap((id) => {
      const session = SESSIONS.find((s) => s.id === id);
      const sid = serviceId(id);
      if (!session || !sid) return [];
      return [
        {
          "@type": "Service",
          "@id": sid,
          description: `${session.duration}. ${session.body ?? session.lead}.`.replace(/\.\.$/, "."),
        },
      ];
    }),
  };
}

/** The live page's SEO; pages the live site doesn't have use their own (content.seo), in the same format. */
function seoOf(path: string, content: PageContent): SeoEntry {
  const source = content.seoFrom ?? path;
  if (hasSeo(source)) return seoFor(source, content.seoRename);
  const own = content.seo ?? (content.title ? { title: content.title } : null);
  if (!own) throw new Error(`${path} has no live SEO and no content.seo`);
  return { ...newPageEntry(path, own, content.noindex), schema: trailOf(path, content, own.title) };
}

/** The breadcrumb of a page without live SEO, the same trail its hero shows. */
function trailOf(path: string, content: PageContent, title: string) {
  const hero = content.blocks.find((block) => block.type === "hero");
  const name = hero ? [hero.title, hero.accent].filter(Boolean).join(" ") : title.split(" | ")[0];
  return breadcrumbs(path, hero?.crumbs ?? content.crumbs ?? [], name);
}
