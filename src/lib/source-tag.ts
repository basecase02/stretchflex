/**
 * Where a visitor came from, by the tag on the link they followed (26 December 2026, for the
 * studio's ads on Instagram, Facebook and LinkedIn):
 *
 *   ?source=instagram               the studio's own tag: the platform
 *   ?source=facebook&campaign=jan   …and which ad, when there are several
 *   ?utm_source=…&utm_campaign=…    what Meta's and LinkedIn's ad tools fill in; the same
 *
 * Used by the website (src/lib/source.ts) and by the server (api/gift/arrivals.ts,
 * api/gift/unfinished.ts), so a tag is tidied the same way everywhere.
 */
export type SourceTag = { source: string; campaign: string };

/** Short names and Meta's own ({{site_source_name}}: fb, ig, msg, an) for the platforms. */
export const TAG_ALIASES: Record<string, string> = {
  ig: "instagram", insta: "instagram",
  fb: "facebook", msg: "messenger", an: "audience-network",
  li: "linkedin", lnkd: "linkedin", "linked-in": "linkedin",
  tt: "tiktok", yt: "youtube", gads: "google", adwords: "google",
};

export const TAG_MAX = 40;

/** Robots and link previews, by their own names. In-app browsers (Instagram, Facebook, LinkedIn) are people. */
export const ROBOT = /bot\b|bot\/|crawl|spider|slurp|facebookexternalhit|facebot|whatsapp|lighthouse|headless|preview/i;

/** A tag as it is kept and shown: small letters, numbers and dashes, at most 40. "" if nothing is left. */
export function tidyTag(value: unknown): string {
  const t = String(value ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, TAG_MAX)
    .replace(/-+$/, "");
  return TAG_ALIASES[t] ?? t;
}

/** The tag on a link's query string ("?source=…"), or null without one. */
export function tagFrom(search: string): SourceTag | null {
  const q = new URLSearchParams(search);
  const source = tidyTag(q.get("source") || q.get("utm_source"));
  return source ? { source, campaign: tidyTag(q.get("campaign") || q.get("utm_campaign")) } : null;
}

/** Tags used for testing ("test", "basecasetest…", "probe" as a word of the tag): left off the studio's page. */
export const isTestTag = (t: Partial<SourceTag>) => /(^|-)(test|testing|basecasetest\w*|probe)(-|$)/.test(`${t.source ?? ""}-${t.campaign ?? ""}`);

/** A tag as a name: "instagram" → "Instagram", "audience-network" → "Audience network". */
export const tagName = (tag: string) => {
  const named: Record<string, string> = { linkedin: "LinkedIn", tiktok: "TikTok", youtube: "YouTube" };
  return named[tag] ?? (tag ? tag[0].toUpperCase() + tag.slice(1).replace(/-/g, " ") : "");
};
