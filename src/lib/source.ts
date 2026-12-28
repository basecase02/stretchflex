/**
 * The tag on the link a visitor came in by (src/lib/source-tag.ts), in the browser:
 *
 * - Remembered for 30 days in this browser, so someone who taps an Instagram ad today and comes
 *   back tomorrow to book still counts as Instagram. A later tagged link takes over.
 * - Each arrival by a tagged link is counted once a day per link (the tag and the page it opens) for the studio's page (POST
 *   /api/gift/arrival, api/gift/arrivals.ts), whether or not they go on to book.
 * - Booking visits (src/lib/booking-visit.ts) and visits to the Join page (src/lib/join-visit.ts)
 *   carry it, so the studio sees which bookings and memberships each platform brought.
 *
 * Only the tag is kept: nothing about the person. Link previews (Facebook's, LinkedIn's) and other
 * robots aren't counted.
 */
import { ROBOT, tagFrom, tidyTag, type SourceTag } from "@/lib/source-tag";

const KEY = "stretchflex-source";
const COUNTED_KEY = "stretchflex-arrived";
const KEEP_MS = 30 * 86_400_000;

type Kept = SourceTag & { at: number };

/** Perth's date, as 2026-12-26. */
const perthDay = () => new Date().toLocaleDateString("en-CA", { timeZone: "Australia/Perth" });

/** The tag this visit counts under: the one on this page's address, or one kept from the last 30 days. */
export function currentTag(): SourceTag | null {
  try {
    const here = tagFrom(window.location.search);
    if (here) return here;
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "null") as Kept | null;
    if (!kept || Date.now() - kept.at > KEEP_MS) return null;
    const source = tidyTag(kept.source);
    return source ? { source, campaign: tidyTag(kept.campaign) } : null;
  } catch {
    return null;
  }
}

/** The page the link opened, as the studio's link maker writes it: /membership, /book-your-session?session=revive-stretch. */
const landing = () => {
  const session = new URLSearchParams(window.location.search).get("session");
  return `${window.location.pathname.replace(/\/+$/, "") || "/"}${session ? `?session=${session}` : ""}`;
};

/** On each page load: a tagged link's tag is kept, and the arrival counted (once a day per link). Never gets in the way: a failure is ignored. */
export function noteArrival() {
  try {
    const tag = tagFrom(window.location.search);
    if (!tag) return;
    localStorage.setItem(KEY, JSON.stringify({ ...tag, at: Date.now() } satisfies Kept));
    if (ROBOT.test(navigator.userAgent)) return;
    const day = perthDay();
    const page = landing();
    const mark = `${day} ${tag.source} ${tag.campaign} ${page}`;
    const counted = (JSON.parse(localStorage.getItem(COUNTED_KEY) ?? "[]") as string[]).filter((m) => m.startsWith(`${day} `));
    if (counted.includes(mark)) return;
    localStorage.setItem(COUNTED_KEY, JSON.stringify([...counted, mark]));
    const body = JSON.stringify({ ...tag, page, device: window.matchMedia("(max-width: 700px)").matches ? "phone" : "computer" });
    if (navigator.sendBeacon?.("/api/gift/arrival", body)) return;
    fetch("/api/gift/arrival", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => {});
  } catch {}
}
