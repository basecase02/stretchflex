import { CIRCLE_PATH, INTRO_OFFER_URL, PHONE } from "./site";
import { GOODLIFE_PATH } from "./goodlife";
import { SENSE_LOGO, SENSE_NAME, SENSE_PATH } from "./sense";
import { ROSSO_LOGO, ROSSO_PATH } from "./rosso";

/**
 * The Inner Circle, StretchFLEX's loyalty program: its own page
 * (/inner-circle, under Memberships in the menu) and a summary on the
 * homepage and on /membership. The facts are the studio's own file; the
 * words are cut to short lines, so the page is quick to read and each part
 * fits one phone screen. The club is named "Goodlife Brookfield Place",
 * because Goodlife's brand rules allow no other form of the name.
 */

export { CIRCLE_PATH };

/** Joining is choosing a membership: the Inner Circle comes with every one. */
const JOIN = "/membership";

export const CIRCLE_HERO = {
  kicker: "Welcome to the",
  title: ["Inner", "Circle"],
  /** The rest of the page's main heading, for search and screen readers. */
  heading: ": StretchFLEX VIP Loyalty Program for Assisted Stretching and Recovery in Perth",
  sub: "The StretchFLEX VIP Loyalty Program",
  join: { label: "Join the Inner Circle", href: JOIN },
  explore: { label: "Explore the benefits", href: "#benefits" },
  points: ["Included with every membership", "Partners in Perth and abroad", "Trinity Arcade, Perth CBD"],
};

/** Phones: the bar at the foot of the screen. */
export const CIRCLE_BAR = { label: "VIP loyalty program", title: "Join the Inner Circle", cta: "Join now", href: JOIN };

/** The program in two lines, for shared links (the file's own line). */
export const CIRCLE_SUMMARY =
  "More than a membership. Priority booking, member-only events, retreat invitations and exclusive rewards from our partners in Perth and around the world.";

/** The homepage's section and the box on /membership: what it is, in three points. */
export const CIRCLE_SHORT = {
  line: "Included with every membership, at no extra cost.",
  points: ["Priority booking", "Partner rewards in Perth and abroad", "Member events and retreat invitations"],
};

/** What is printed on the member card. */
export const CIRCLE_CARD = { tier: "VIP Member", mark: "IC", name: "Inner Circle", line: "Move better · Recover better · Live better" };

export const CIRCLE_INTRO = {
  kicker: "More than a membership",
  title: "Your commitment to yourself deserves to be rewarded.",
  line: "The Inner Circle is how we say thank you.",
  stats: [
    { figure: "1:1", text: "One-on-one, every session" },
    { figure: "20%", text: "Off with our partners, in Perth and overseas" },
    { figure: "VIP", text: "Priority booking and invitations" },
    { figure: "$0", text: "Extra cost. Included with your membership" },
  ],
};

export type BenefitIcon = "calendar" | "crown" | "retreat" | "people" | "page" | "bottle";

export const CIRCLE_BENEFITS = {
  kicker: "Your privileges",
  title: "Inner Circle Member Benefits",
  items: [
    { icon: "calendar", title: "Priority Booking", text: "First access to the times that suit you best." },
    { icon: "crown", title: "Exclusive Partner Rewards", text: "Member pricing at partner gyms, clinics, day spas and retreats." },
    { icon: "retreat", title: "Retreat Invitations", text: "First invited to StretchFLEX retreats and wellness escapes." },
    { icon: "people", title: "Workshop Access", text: "Workshops on mobility, recovery and performance." },
    { icon: "page", title: "Member-Only Resources", text: "Guidance from our team between visits." },
    { icon: "bottle", title: "Supplement Savings", text: "Member savings on the supplements we stock." },
  ] satisfies { icon: BenefitIcon; title: string; text: string }[],
};

export const CIRCLE_PARTNERS = {
  kicker: "Our circle of partners",
  label: "Local and international",
  title: "Rewards that travel with you",
  hand: "travel",
  items: [
    {
      slug: "goodlife",
      href: GOODLIFE_PATH,
      logo: { src: "/images/partners/goodlife-health-clubs-stacked-white.svg", width: 330, height: 133 },
      photo: { src: "/images/stretch/stretch-hip-extension.jpg", position: "50% 40%" },
      place: "Perth · Fitness",
      name: "Goodlife Brookfield Place",
      amount: "20% off",
      on: "a gym membership",
    },
    {
      slug: "sense",
      href: SENSE_PATH,
      logo: SENSE_LOGO,
      photo: { src: "/images/partners/sense/yam-khang-fire-foot.jpg", position: "22% 30%" },
      place: "Thailand · Wellness Retreat",
      name: SENSE_NAME,
      amount: "20% off",
      on: "all treatments",
    },
    {
      slug: "rosso",
      href: ROSSO_PATH,
      logo: ROSSO_LOGO,
      photo: null,
      place: "Perth CBD · Neighbourhood",
      name: "Rosso Espresso",
      amount: "On us",
      on: "a coffee and a protein bar or ball after every paid session",
    },
  ],
};

export const CIRCLE_STEPS = {
  kicker: "Simple to join",
  title: "How the Inner Circle works",
  lead: "No points to track and no cards to stamp.",
  items: [
    { title: "Choose your membership", text: "Pick the one that suits your goals." },
    { title: "Join the Inner Circle", text: "You are welcomed in automatically." },
    { title: "Enjoy your rewards", text: "Priority booking, member events and partner rewards." },
  ],
};

export const CIRCLE_MEMBERSHIPS = {
  kicker: "Your way in",
  title: "Memberships that unlock the Inner Circle",
  hand: "unlock",
  lead: "Billed weekly by direct debit.",
  sets: [
    {
      title: "Core Memberships",
      sub: "One-on-one assisted stretching",
      /** `slug` is the membership's card artwork and its place on /membership. */
      tiers: [
        { slug: "revive", name: "Revive", text: "2 × 30 minutes a week" },
        { slug: "prime", name: "Prime", text: "2 × 45 minutes a week" },
        { slug: "ultimate", name: "Ultimate", text: "2 × 60 minutes a week" },
      ],
      cta: { label: "View core memberships", href: "/membership#assisted-stretching" },
    },
    {
      title: "Integrated Recovery",
      sub: "Photobiotic Assisted Stretching, plus 1 Recovery Stack a week",
      tiers: [
        { slug: "bronze", name: "Bronze", text: "2 × 44 minutes a week" },
        { slug: "silver", name: "Silver", text: "2 × 59 minutes a week" },
        { slug: "gold", name: "Gold", text: "2 × 74 minutes a week" },
      ],
      cta: { label: "View recovery memberships", href: "/membership#performance-recovery" },
    },
  ],
};

export const CIRCLE_STARTER = {
  kicker: "New to StretchFLEX?",
  title: "Start with a Revive Stretch",
  text: "Try one-on-one assisted stretching and meet our team.",
  label: "First visit offer",
  price: "$45",
  was: "Usually $65",
  cta: { label: "Book your first stretch", href: INTRO_OFFER_URL },
};

export const CIRCLE_QUOTE = ["Move better.", "Recover better.", "Live better.", "Together."];

export const CIRCLE_FAQS = {
  kicker: "Good to know",
  title: "Inner Circle FAQs",
  items: [
    {
      title: "What is the StretchFLEX Inner Circle?",
      body: "The Inner Circle is the StretchFLEX VIP loyalty program. It rewards our members with priority booking, member-only resources, workshop access, retreat invitations, supplement savings and exclusive offers from our partner organisations in Perth and around the world.",
    },
    {
      title: "How do I join the Inner Circle?",
      body: "Join any StretchFLEX membership and you are welcomed into the Inner Circle. Your benefits begin from your first membership session.",
    },
    {
      title: "Which partners are part of the Inner Circle?",
      body: "Current partners include Goodlife Brookfield Place in Perth, with 20% off a gym membership, and Sense Dhara Dhevi Wellness Club in Thailand, with 20% off all treatments. New partners across health, wellness, day spas and retreats are being added locally and internationally.",
    },
    { title: "Is the Inner Circle an extra cost?", body: "No. Inner Circle benefits are included with your StretchFLEX membership at no additional cost." },
    {
      title: "Can I try StretchFLEX before joining?",
      body: "Yes. New clients can book their first Revive Stretch for $45 (usually $65) to experience one-on-one assisted stretching before choosing a membership.",
    },
    {
      title: "Where is StretchFLEX located?",
      body: `StretchFLEX is located in Trinity Arcade in the Perth CBD, Western Australia. Call [${PHONE.label}](${PHONE.href}) or email [info@stretchflex.au](mailto:info@stretchflex.au).`,
    },
  ],
};

export const CIRCLE_FINAL = {
  kicker: "Your circle is waiting",
  title: ["Step inside the", "Inner Circle"],
  text: "VIP privileges and partner rewards from your very first session.",
  call: { label: `Call ${PHONE.label}`, href: PHONE.href },
  terms: [
    "Partner offers are provided by each partner and are subject to their own terms, availability and change. Inner Circle benefits apply to active StretchFLEX members only and may be updated from time to time.",
    "StretchFLEX is a trading name of Wellbeing Beyond Wellness Pty Ltd, ABN 42 687 612 611.",
  ],
};
