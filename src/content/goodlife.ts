/**
 * The Goodlife Health Clubs partnership (brochure "Goodlife x StretchFLEX
 * Partnership", December 2026): the three privileges, what each session
 * costs at the member rates, and the message the contact form starts with
 * when someone claims one.
 *
 * Goodlife's wording rules (their Membership Manager's email of 4 March
 * 2026): the club is "Goodlife Health Clubs", "Goodlife" or "Goodlife
 * Brookfield Place", never any other name; their logo keeps its own colours
 * (black and blue, or white and blue on a dark background).
 */
import { SESSIONS, SESSION_GROUPS } from "./site";

export const GOODLIFE_PATH = "/partnerships/goodlife";

/** The announcement bar: one short sentence, its first words in bold. */
export const GOODLIFE_BAR = {
  /** Changing this shows the bar again to people who closed the last one. */
  id: "goodlife-2026-12b",
  who: "Goodlife members",
  line: "save up to 50%.",
};

/**
 * The line under the two names, also the partnership's summary on /partnerships.
 * It is set in full lines that run edge to edge (styles/fit-lines.css), so the
 * styles need its size: `fit` is the width, in em, of its longest line when it
 * is broken into two, three and five lines (Albert Sans, regular). Measure
 * again if the sentence changes.
 */
export const GOODLIFE_INTRO = {
  text: "Goodlife Brookfield Place and StretchFLEX in Trinity Arcade are a short walk apart in the Perth CBD. Members of one are looked after at the other.",
  fit: { two: 33.75, three: 23.67, five: 13.54 },
};

export type Fit = typeof GOODLIFE_INTRO.fit;

/** The measured widths, as the custom properties fit-lines.css reads. */
export const fitStyle = (fit: Fit) => ({ "--fit-2": fit.two, "--fit-3": fit.three, "--fit-5": fit.five }) as Record<string, number>;

export type Claim = "partner" | "first" | "member" | "goodlife";

/** What the contact form's message starts with, by the claim in its address (?claim=first). */
export const CLAIM_MESSAGES: Record<Claim, string> = {
  partner: "I'd like to claim my Goodlife and StretchFLEX partnership rate.",
  first: "I'm a new Goodlife Brookfield Place member and I'd like to claim 50% off my first StretchFLEX session.",
  member: "I'm a Goodlife member and I'd like to claim my 20% member rate at StretchFLEX.",
  goodlife: "I'm a StretchFLEX Inner Circle member and I'd like to claim 20% off a Goodlife Brookfield Place membership.",
};

export const claimHref = (claim: Claim) => `/contact-us?claim=${claim}#message`;

export type Privilege = {
  claim: Exclude<Claim, "partner">;
  /** Who holds it. */
  holder: string;
  amount: string;
  /** What the saving is on. */
  on: string;
  /** The condition, as the partnership terms give it. */
  term: string;
  /** Where it is used. */
  at: "stretchflex" | "goodlife";
};

export const PRIVILEGES: Privilege[] = [
  {
    claim: "first",
    holder: "New Goodlife Brookfield Place members",
    amount: "50%",
    on: "your first StretchFLEX session",
    term: "Any service. First session only.",
    at: "stretchflex",
  },
  {
    claim: "member",
    holder: "Every Goodlife member",
    amount: "20%",
    on: "every StretchFLEX service, every visit",
    term: "For as long as your Goodlife membership is active.",
    at: "stretchflex",
  },
  {
    claim: "goodlife",
    holder: "StretchFLEX Inner Circle members",
    amount: "20%",
    on: "a Goodlife Brookfield Place membership",
    term: "An Inner Circle Club benefit.",
    at: "goodlife",
  },
];

/** A new member's way in, word for word from the brochure. `amount` is the pass they hold at that step. */
export const JOURNEY: { title: string; text: string; amount?: string }[] = [
  { title: "Join Goodlife Brookfield Place", text: "Sign up as a new member. Your partnership benefits begin from day one." },
  { title: "First session at 50% off", text: "Book any StretchFLEX service at Trinity Arcade and experience it at half price.", amount: "50%" },
  { title: "20% off, every visit after", text: "Your member rate applies to every session that follows, while your Goodlife membership is active.", amount: "20%" },
];

export type Rate = { id: string; name: string; lead: string; minutes: number; standard: number; note?: string };
export type RateGroup = { id: string; title: string; photo: GroupPhoto; rates: Rate[] };

type GroupPhoto = { src: string; alt: string; position: string };

/** A studio photo for each group, so it is clear at a glance what the sessions are. */
const GROUP_PHOTOS: Record<(typeof SESSION_GROUPS)[number]["id"], GroupPhoto> = {
  stretch: { src: "/images/stretch/stretch-side-reach.jpg", alt: "A StretchFLEX therapist guiding a client through an assisted side stretch on the treatment table", position: "50% 45%" },
  photobiotic: { src: "/wp-content/uploads/2026/06/StretchFLEX-123.webp", alt: "A client standing between two red light therapy panels", position: "50% 5%" },
  recovery: { src: "/images/recovery-lounge.jpg", alt: "A client resting in compression boots in the StretchFLEX recovery lounge", position: "62% 60%" },
};

/** The session the brochure marks. */
const NOTES: Record<string, string> = { "photobiotic-59": "Most requested" };

/**
 * Every single session, in the site's three groups (SESSION_GROUPS).
 * Nothing here is typed in twice. The name, description, length and standard price are the
 * session's own (SESSIONS in src/content/site.ts); on the live site the
 * standard price is then read from Acuity (GET /api/gift/prices), so a price
 * changed there shows here without a new build. The member prices are always
 * worked out from the standard price, on the page (priceAfter).
 */
export const RATE_GROUPS: RateGroup[] = SESSION_GROUPS.map(({ id, title, sessionIds }) => ({
  id,
  title,
  photo: GROUP_PHOTOS[id],
  rates: sessionIds.flatMap((sessionId) => {
    const session = SESSIONS.find((s) => s.id === sessionId);
    return session ? [{ id: session.id, name: session.name, lead: session.lead, minutes: parseInt(session.duration, 10), standard: session.price, note: NOTES[session.id] }] : [];
  }),
}));

/** The two savings, in per cent. */
export const FIRST_SESSION_OFF = 50;
export const MEMBER_OFF = 20;

/** A price with a saving taken off, to the cent. */
export const priceAfter = (standard: number, percentOff: number) => Math.round(standard * (100 - percentOff)) / 100;

/** "$72.50", "$96": cents only when there are some. */
export const dollars = (amount: number) => `$${Number.isInteger(amount) ? amount : amount.toFixed(2)}`;

/** The partnership's terms, word for word from the brochure. */
export const GOODLIFE_TERMS =
  "Partnership terms: the 50% offer applies to the first StretchFLEX session only, for new members who join through Goodlife Brookfield Place. The 20% StretchFLEX rate applies to existing Goodlife members, and to new members from their second session, while their Goodlife membership is active. The 20% Goodlife membership offer is an Inner Circle Club benefit for StretchFLEX members.";
