import type { Tier } from "@/components/pages/membership/collection";

/**
 * The six memberships, as the client's content document words them. Shown on
 * /membership (src/content/pages/membership.ts) and on the page where one is
 * joined (/membership/join).
 */

/** Collection one: Assisted Stretching Memberships. */
export const ASSISTED_TIERS: Tier[] = [
  {
    slug: "revive",
    name: "Revive",
    tagline: "Your foundation for better movement.",
    body: [
      "Ideal if you are introducing regular assisted stretching into your lifestyle. Two 30-minute sessions each week let you address areas of tightness, maintain flexibility and give your body the consistent attention it deserves.",
    ],
    includes: [
      "2 × Revive Stretch sessions (30 minutes) every week",
      "Professional, therapist-guided stretching",
      "Regular attention to flexibility and mobility",
      "A consistent weekly recovery routine",
      "Priority booking for your preferred times",
    ],
    price: "$89",
    was: "$130",
    save: "$41",
    facts: ["$44.50 per session", "3-month minimum"],
  },
  {
    slug: "prime",
    name: "Prime",
    tagline: "More time. More attention. Better movement.",
    body: [
      "For those ready to take their flexibility and mobility routine further. Two 45-minute sessions each week give your therapist time to work through multiple areas of the body and address your individual movement needs.",
      "Whether you train hard, manage a demanding schedule or simply want to look after your body properly, Prime gives you more time to do it.",
    ],
    includes: [
      "2 × Prime Mobility Stretch sessions (45 minutes) every week",
      "Extended therapist-guided stretching",
      "More time for targeted flexibility and mobility work",
      "Personalised attention to your movement needs",
      "Priority booking for your preferred times",
    ],
    price: "$139",
    was: "$190",
    save: "$51",
    facts: ["$69.50 per session", "3-month minimum"],
  },
  {
    slug: "ultimate",
    name: "Ultimate",
    tagline: "Our most complete stretching membership.",
    body: [
      "For those who refuse to compromise on their physical wellbeing. Two 60-minute sessions each week give you the most dedicated therapist time in our Assisted Stretching collection, with room for a thorough, full-body approach to flexibility, mobility and recovery.",
    ],
    includes: [
      "2 × The Ultimate Stretch sessions (60 minutes) every week",
      "Comprehensive therapist-guided stretching",
      "Extended time for full-body mobility and flexibility work",
      "Individual attention to multiple areas of restriction",
      "Priority booking for your preferred times",
    ],
    price: "$180",
    was: "$240",
    save: "$60",
    facts: ["$90 per session", "3-month minimum"],
  },
];

/** Collection two: Performance & Recovery Memberships. */
export const RECOVERY_TIERS: Tier[] = [
  {
    slug: "bronze",
    name: "Bronze",
    tagline: "Your introduction to integrated recovery.",
    body: [
      "Designed for those ready to take their routine beyond conventional stretching. Each week you receive two Photobiotic Assisted Stretching sessions and one De-Compression Recovery Stack: mobility work, light technology and dedicated recovery time in one plan.",
    ],
    includes: [
      "2 × The Rapid Reset (44 minutes: 30-minute assisted stretch plus 14 minutes of photobiomodulation) every week",
      "1 × De-Compression Recovery Stack (20 minutes) every week",
      "Professionally guided assisted stretching",
      "Priority booking for your preferred times",
    ],
    price: "$250",
    was: "$360",
    save: "$110",
    facts: ["2 × 44 min + 1 × 20 min recovery", "4-week minimum"],
    after: "Three dedicated recovery experiences every week. One smarter way to look after your body.",
  },
  {
    slug: "silver",
    name: "Silver",
    tagline: "Elevate your recovery. Support your performance.",
    body: [
      "Silver takes your mobility and recovery to another level. Two extended Photobiotic Assisted Stretching sessions and one De-Compression Recovery Stack each week give you more time for comprehensive stretching alongside advanced recovery technology.",
      "Ideal for active individuals, fitness enthusiasts and busy professionals who want a more complete approach to their physical wellbeing.",
    ],
    includes: [
      "2 × The Performance Protocol (59 minutes: 45-minute assisted stretch plus 14 minutes of photobiomodulation) every week",
      "1 × De-Compression Recovery Stack (20 minutes) every week",
      "Extended therapist-guided stretching",
      "Targeted flexibility and mobility work",
      "Priority booking for your preferred times",
    ],
    price: "$295",
    was: "$410",
    save: "$115",
    facts: ["2 × 59 min + 1 × 20 min recovery", "4-week minimum"],
    after: "More time for mobility. More time for recovery. More value every week.",
  },
  {
    slug: "gold",
    name: "Gold",
    tagline: "The complete StretchFLEX experience.",
    body: [
      "Our most comprehensive membership, for those who place a high priority on movement quality and consistent recovery. Gold combines two full Photobiotic Assisted Stretching sessions with one De-Compression Recovery Stack every week, giving you the most therapist time and the fullest access to our integrated recovery technology.",
    ],
    includes: [
      "2 × The Architectural Overhaul (74 minutes: 60-minute assisted stretch plus 14 minutes of photobiomodulation) every week",
      "1 × De-Compression Recovery Stack (20 minutes) every week",
      "Comprehensive therapist-guided stretching",
      "Extended full-body flexibility and mobility work",
      "Priority booking for your preferred times",
    ],
    price: "$330",
    was: "$450",
    save: "$120",
    facts: ["2 × 74 min + 1 × 20 min recovery", "4-week minimum"],
    after: "Three premium recovery experiences every week. One exceptional commitment to your body.",
  },
];

/**
 * Joining: each membership is a private subscription in Acuity ("Membership:
 * Revive" and so on, under Packages, Gifts & Subscriptions), billed weekly,
 * whose sessions reset every week. `product` is that subscription's id,
 * `sessions` the bookable sessions it covers each week (ids from SESSIONS in
 * src/content/site.ts).
 */
export type Plan = Tier & {
  collection: string;
  /** The weekly price in dollars. */
  weekly: number;
  product: number;
  sessions: { id: string; each: number }[];
  /** The minimum term in words, and in weekly payments. */
  term: string;
  weeks: number;
};

const RECOVERY_STACK = { id: "de-compression-recovery-stack", each: 1 };

const JOIN: Record<string, Pick<Plan, "product" | "sessions">> = {
  revive: { product: 2349450, sessions: [{ id: "revive-stretch", each: 2 }] },
  prime: { product: 2349451, sessions: [{ id: "prime-mobility-stretch", each: 2 }] },
  ultimate: { product: 2349452, sessions: [{ id: "ultimate-stretch", each: 2 }] },
  bronze: { product: 2349453, sessions: [{ id: "photobiotic-44", each: 2 }, RECOVERY_STACK] },
  silver: { product: 2349454, sessions: [{ id: "photobiotic-59", each: 2 }, RECOVERY_STACK] },
  gold: { product: 2349455, sessions: [{ id: "photobiotic-74", each: 2 }, RECOVERY_STACK] },
};

const plans = (tiers: Tier[], collection: string, term: string, weeks: number): Plan[] =>
  tiers.map((tier) => ({ ...tier, ...JOIN[tier.slug], collection, term, weeks, weekly: Number(tier.price.replace(/[^\d.]/g, "")) }));

export const PLANS: Plan[] = [
  ...plans(ASSISTED_TIERS, "Assisted Stretching Memberships", "3 months (13 weeks)", 13),
  ...plans(RECOVERY_TIERS, "Performance & Recovery Memberships", "4 weeks", 4),
];

/**
 * The minimum term, spelled out (the studio asked for it to be clearer than "three months (13
 * weekly payments)", 15 December 2026): how many payments, of how much, and what they come to.
 * The totals are the ones on /membership ("Minimum total cost: Revive $1,157…").
 */
export const minimumOf = (plan: Plan) =>
  `Minimum term: ${plan.term}. You make ${plan.weeks} weekly payments of ${plan.price}, $${(plan.weeks * plan.weekly).toLocaleString("en-AU")} in total, before you can cancel.`;

/**
 * The least a member pays in all, as one figure, for beside the weekly price where a membership is joined.
 * Australian Consumer Law (section 48) asks for it wherever a part of the price ("$89/week") is shown for a
 * deal with a minimum term. Added at the studio's word, 28 December 2026.
 */
export const minimumTotalOf = (plan: Plan) => `Minimum total $${(plan.weeks * plan.weekly).toLocaleString("en-AU")} (${plan.weeks} weekly payments of ${plan.price})`;

/**
 * How a membership works, in short lines: the weekly auto-debit, that members book their own
 * sessions, the hold and cancelling. Taken from /membership-terms (sections 2 to 5 and 7), and said
 * the same way wherever a member meets them: before they pay (the Join page), under the bookings
 * tracker (/my-bookings), on their member page and in their welcome email.
 * `joining`: on the Join page the first payment is today's, and the lock-in (the minimum term,
 * section 3 of the terms) has a line of its own. It gives the weekly price beside the regular one and the
 * weekly saving (the figures on /membership), not the term's total: the studio asked for that on
 * 26 December 2026. The total is beside the weekly price at the top of the Join page (minimumTotalOf) and on
 * /membership (its note).
 */
export type Fact = { key: "debit" | "term" | "book" | "pause" | "cancel"; label: string; text: string };
export const factsOf = (plan?: Plan | null, joining = false): Fact[] => {
  const each = plan?.sessions.reduce((sum, s) => sum + s.each, 0) ?? 0;
  const term: Fact[] =
    plan && joining
      ? [
          {
            key: "term",
            label: "Lock-in",
            text: `A minimum term of ${plan.term} at ${plan.price} a week, not the regular ${plan.was}. You save ${plan.save} every week. After that it’s week to week.`,
          },
        ]
      : [];
  return [
    {
      key: "debit",
      label: "Auto-debit",
      text: plan
        ? `A subscription: your card is charged ${plan.price} automatically every week${joining ? ", starting today," : ""} until you cancel.`
        : "A subscription: your card is charged automatically every week until you cancel.",
    },
    ...term,
    { key: "book", label: "Booking", text: `You book your own sessions online with your membership code${each ? `: ${each} a week` : ""}. They don’t carry over.` },
    { key: "pause", label: "Pause", text: "One hold of up to 30 days. Book it from your member page at least 7 days before." },
    {
      key: "cancel",
      label: "Cancel",
      text: `Online from your member page, or by email. It ends at the end of your minimum term${plan ? ` (${plan.weeks} weekly payments)` : ""}; after that, at the end of the week you cancel in.`,
    },
  ];
};

export const planBySlug = (slug: string | null) => PLANS.find((plan) => plan.slug === slug) ?? null;

/** The member page: a member's own sign-in, then their membership, code, sessions left and bookings. */
export const MEMBER_PAGE = "/membership/account";

/** Where a membership is joined: on the site, paying in Acuity's checkout. */
export const joinHref = (slug: string) => `/membership/join?plan=${slug}`;
