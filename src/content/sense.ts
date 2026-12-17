/**
 * The Sense Dhara Dhevi Wellness Club partnership, Chiang Mai, Thailand
 * (brochure page "Sense Dhara Dhevi x StretchFLEX", December 2026). One
 * benefit: StretchFLEX Inner Circle members take 20% off every treatment.
 *
 * The treatments and their standard prices are the club's own (its Wellness &
 * Spa Menu, checked 17 December 2026). If Sense changes a price, change it
 * here: the member price is worked out from it on the page.
 */
import type { Fit } from "./goodlife";
import { CIRCLE_PATH } from "./site";

export const SENSE_PATH = "/partnerships/sense-dhara-dhevi";
export const SENSE_NAME = "Sense Dhara Dhevi Wellness Club";
const PHOTOS = "/images/partners/sense";

/** Sense's logo in its own cream, so it is always shown on dark. */
export const SENSE_LOGO = { src: `${PHOTOS}/sense-dhara-dhevi-cream.png`, width: 640, height: 666 };

/** What an Inner Circle member saves, in per cent. */
export const SENSE_OFF = 20;

export const SENSE_HERO = {
  kicker: "International partners",
  /** Set in full lines, edge to edge (styles/fit-lines.css): the widths of its longest line in three, four and five lines. */
  lead: "Keep your body looked after wherever life takes you. StretchFLEX Inner Circle members are welcomed at Sense Dhara Dhevi Wellness Club in Chiang Mai, where Lanna healing traditions meet modern thermal bathing.",
  fit: { two: 33, three: 24.5, five: 20.2 } satisfies Fit,
  photo: {
    src: `${PHOTOS}/yam-khang-fire-foot.jpg`,
    alt: "A therapist at Sense Dhara Dhevi Wellness Club in Chiang Mai warming his foot over a flame during Yam Khang, the Lanna fire foot therapy",
    name: "Yam Khang",
    what: "Lanna Fire Foot Therapy",
    place: "Chiang Mai · Thailand",
  },
};

/** The line for the card on /partnerships: the lead without its first sentence, with its own measured widths (two, three, four lines). */
export const SENSE_SUMMARY = {
  text: "StretchFLEX Inner Circle members are welcomed at Sense Dhara Dhevi Wellness Club in Chiang Mai, where Lanna healing traditions meet modern thermal bathing.",
  fit: { two: 36.3, three: 24.5, five: 18.5 } satisfies Fit,
};

export type SensePass = { id: "first" | "member" | "join"; holder: string; amount: string; unit: string; on: string; /** In the stub: a note, or (without one) our logo. */ note?: string; cta: string; href: string };

/** The three passes, as the brochure has them. */
export const SENSE_PASSES: SensePass[] = [
  { id: "first", holder: "StretchFLEX Inner Circle members", amount: `${SENSE_OFF}%`, unit: "off", on: `all treatments at ${SENSE_NAME}`, note: "An Inner Circle Club benefit. Treatments only.", cta: "Claim", href: "#claim" },
  { id: "member", holder: "Every visit to Chiang Mai", amount: "Every", unit: "time", on: "your member rate applies, for as long as your Inner Circle membership is active", cta: "Claim", href: "#claim" },
  { id: "join", holder: "Not yet a member?", amount: "Join", unit: "now", on: "Become a StretchFLEX member to enter the Inner Circle", cta: "Join", href: CIRCLE_PATH },
];

export const SENSE_JOURNEY = [
  { title: "Join the Inner Circle", text: "Become a StretchFLEX member at Trinity Arcade, Perth CBD, and your Inner Circle benefits are ready from day one." },
  { title: "Plan your escape", text: "Heading to Northern Thailand? Book your Sense treatments at least 24 hours ahead to secure your preferred time." },
  { title: `Restore at ${SENSE_OFF}% off`, text: `Present your Inner Circle membership and enjoy ${SENSE_OFF}% off every treatment during your stay.` },
] as const;

export const SENSE_JOURNEY_LINE = "Move well in Perth. Restore in Chiang Mai. The same standard of care, wherever you are.";

export const SENSE_THERAPIES = {
  title: "Signature Lanna Therapies",
  lead: "Ancient Northern Thai healing traditions",
  list: [
    { name: "Yam Khang", what: "Fire Foot Therapy" },
    { name: "Joo Ya", what: "Herbal Heat Compress" },
    { name: "Tok Sen", what: "Rhythmic Tapping Massage" },
    { name: "Ched Haek", what: "Lanna Gua Sha" },
    { name: "Ancient Lanna Journey", what: "Massage and Lanna therapy package" },
  ],
  photo: { src: `${PHOTOS}/garden.jpg`, alt: "The garden at Sense Dhara Dhevi: a carved teak column, a small gold-roofed shrine and a brick bridge over the lotus pond" },
};

export const SENSE_THERMAL = {
  title: "The Thermal Experience",
  lead: "Designed for detoxification and deep muscle relaxation",
  pools: [
    { id: "salt", name: "Himalayan Salt Pool" },
    { id: "volcanic", name: "Volcanic Mineral Pool" },
    { id: "baths", name: "Healing Baths" },
    { id: "steam", name: "Herbal Steam Room" },
    { id: "sauna", name: "Sauna" },
  ],
} as const;

export const SENSE_PHONE = { label: "+66 81 624 4979", href: "tel:+66816244979" };
export const SENSE_LINE = { label: "@804dnpox", href: "https://line.me/R/ti/p/@804dnpox" };
export const SENSE_SITE = "https://www.sensemassagespa.com/sense-dhara-dhevi-wellness-club";

export const SENSE_FACTS: { label: string; value: string; href?: string }[] = [
  { label: "Find us", value: "51/4 Tambon Tha Sala, Mueang Chiang Mai 50000" },
  { label: "Open", value: "Daily, 11:00 am to 8:00 pm" },
  { label: "Bookings", value: SENSE_PHONE.label, href: SENSE_PHONE.href },
  { label: "LINE", value: SENSE_LINE.label, href: SENSE_LINE.href },
];

export const SENSE_BOOKING_NOTE = "Bookings at Sense are required at least 24 hours in advance. For same-day availability, call the club directly.";

export type Treatment = { name: string; text: string; baht: number; photo: { src: string; alt: string; position?: string } };

/** One-hour treatments, with the club's standard price in Thai baht. */
export const SENSE_TREATMENTS: Treatment[] = [
  {
    name: "Traditional Thai Massage",
    text: "Classic Thai bodywork to release tension and restore movement.",
    baht: 600,
    photo: { src: `${PHOTOS}/thai-massage-garden.jpg`, alt: "A therapist working on a guest's lower legs under a garden pavilion", position: "50% 70%" },
  },
  {
    name: "Thai Yoga Massage",
    text: "Assisted stretching, Thai style. A natural partner to your StretchFLEX sessions.",
    baht: 700,
    photo: { src: `${PHOTOS}/thai-yoga-massage.jpg`, alt: "A therapist lifting a guest's leg into an assisted Thai stretch", position: "50% 60%" },
  },
  {
    name: "Head, Back and Shoulders",
    text: "Focused relief for the areas that carry the most from desk and travel.",
    baht: 700,
    photo: { src: `${PHOTOS}/lattice-room.jpg`, alt: "A therapist massaging a seated guest's head", position: "50% 40%" },
  },
  {
    name: "Deep Tissue Thai Massage",
    text: "Firm, deeper pressure for tight, hard-working muscles.",
    baht: 800,
    photo: { src: `${PHOTOS}/deep-tissue.jpg`, alt: "Two hands pressing into a guest's back", position: "50% 60%" },
  },
  {
    name: "Aroma Oil Massage",
    text: "Flowing massage with aromatic oils to calm the body and mind.",
    baht: 1000,
    photo: { src: `${PHOTOS}/aroma-oil.jpg`, alt: "A therapist pouring warm oil onto a guest's back", position: "50% 60%" },
  },
  {
    name: "Hot Herbal Ball Massage",
    text: "Warm Thai herbal compresses to soothe and loosen stiff muscles.",
    baht: 1200,
    photo: { src: `${PHOTOS}/herbal-ball.jpg`, alt: "Massage oil and a wrapped herbal compress on a wooden tray beside a guest", position: "50% 85%" },
  },
];

export const SENSE_RATES_LEAD = `Signature one-hour treatments at Sense Dhara Dhevi, with your Inner Circle rate already worked out.`;
export const SENSE_RATES_NOTE = `Prices in Thai baht (฿) per one-hour treatment, as listed by ${SENSE_NAME}. Prices are set by Sense and may change. Your ${SENSE_OFF}% Inner Circle rate applies to all treatments at Sense Dhara Dhevi.`;

/** "1,200", shown after a baht sign. */
export const baht = (amount: number) => amount.toLocaleString("en-AU");

export const SENSE_CLAIM = {
  lead: "No codes, no vouchers. Tell Sense you are a StretchFLEX Inner Circle member and your rate is ready.",
  member: {
    title: "Inner Circle members",
    text: `Mention your StretchFLEX Inner Circle membership when you book with ${SENSE_NAME}, and present it when you arrive. Your ${SENSE_OFF}% partnership rate is applied to your treatments.`,
  },
  join: {
    title: "Not yet in the Inner Circle?",
    text: "Join a StretchFLEX membership at Trinity Arcade, Perth CBD, and unlock this benefit along with priority booking, member events and partner rewards in Perth and abroad.",
  },
};

/** The partnership's terms, word for word from the brochure. */
export const SENSE_TERMS =
  "Partnership terms: the 20% offer applies to treatments at Sense Dhara Dhevi Wellness Club only and does not include accommodation, food and beverages or retail. Available to active StretchFLEX Inner Circle members, who may be asked to show proof of membership. Bookings are subject to availability and to Sense Dhara Dhevi Wellness Club's own terms, including booking at least 24 hours in advance. Cannot be combined with other offers. The 20% Sense offer is an Inner Circle Club benefit. Either party may vary or end the partnership. StretchFLEX is a trading name of Wellbeing Beyond Wellness Pty Ltd, ABN 42 687 612 611.";
