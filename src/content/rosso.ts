import { ARTG_STATEMENT, INTRO_SESSION, SESSIONS } from "./site";
import type { Fit } from "./goodlife";

/**
 * The Rosso Espresso partnership (their landing page copy, December 2026):
 * what a Rosso customer gets at StretchFLEX, how it works, and what a
 * StretchFLEX client gets at Rosso.
 *
 * There is no promo code: a Rosso customer brings the StretchFLEX card they
 * pick up with their coffee. The $45 first Revive Stretch is the same one as
 * /first-time-visitors/intro-offer, so its price comes from there.
 *
 * Shown as a pop-up on /partnerships (components/pages/rosso/rosso-modal.tsx).
 * Its address is /partnerships#rosso-espresso, which opens it straight away:
 * use that for links and the QR code on the card. It is not in the menu.
 *
 * There is also a full page for it, hidden for now (content/pages/
 * rosso-espresso.tsx says how to bring it back).
 */
export const ROSSO_SLUG = "rosso-espresso";
export const ROSSO_PATH = `/partnerships#${ROSSO_SLUG}`;

/** What the Revive Stretch costs on any other visit. */
const USUALLY = `$${SESSIONS.find((s) => s.id === "revive-stretch")!.price}`;

/** Rosso's logo, white only, as they supplied it: it always sits on a dark colour. */
export const ROSSO_LOGO = { src: "/images/partners/rosso-espresso-white.png", width: 654, height: 145 };

/** Where "Book" goes: the $45 first visit. */
export const ROSSO_BOOK = { label: `Book your $${INTRO_SESSION.price} Revive Stretch`, href: INTRO_SESSION.bookHref! };

/**
 * The summary on /partnerships. Set in full lines like Goodlife's: `fit` is
 * its longest line, in em, when it is broken into two and three (see
 * GOODLIFE_INTRO in goodlife.ts). It is shorter than Goodlife's, so on phones
 * it takes four lines, not five.
 */
export const ROSSO_INTRO: { text: string; fit: Fit } = {
  text: "As Perth CBD neighbours, Rosso Espresso and StretchFLEX have teamed up to make feeling better part of your everyday routine.",
  fit: { two: 29.1, three: 19.35, five: 14.97 },
};

/** The first screen. The lead is also set in full lines (.rx-hero__lead in rosso.css has its measured widths). */
export const ROSSO_HERO = {
  kicker: "A neighbourhood partnership",
  title: ["Coffee meets", "recovery"],
  tagline: "Better coffee. Better movement. Better living.",
  lead: "Your Rosso coffee just unlocked something good. As neighbours, Rosso Espresso and StretchFLEX have teamed up to make feeling better part of your everyday routine. Enjoy your coffee, then let our therapists take care of the rest.",
  note: "New StretchFLEX clients only. The free red light and recovery extras are exclusive to Rosso Espresso customers.",
};

/** Why the two teamed up: the first two add up to the third. */
export const ROSSO_WHY = {
  lead: "Three things you already value, now under one roof line. A great coffee lifts your morning. Moving well carries you through the day. Together, they make every day feel a little better. That is the whole idea.",
  parts: [
    { pic: "coffee", title: "Good coffee", text: "The daily pause you look forward to, crafted by the team at Rosso Espresso." },
    { pic: "stretch", title: "Physical wellbeing", text: "One-on-one assisted stretching that restores mobility, eases tension and helps your body move freely again." },
    { pic: "day", title: "Feeling better all day", text: "Less stiffness at the desk, more ease in your step, and a calmer, clearer head for whatever comes next." },
  ],
} as const;

/** What a Rosso customer gets. `amount` and `sleeve` are what the cup's sleeve says. */
export const ROSSO_OFFERS = [
  {
    tone: "red",
    amount: `$${INTRO_SESSION.price}`,
    sleeve: `usually ${USUALLY}`,
    title: "First Revive Stretch",
    text: "A personalised assisted stretch session with a qualified therapist. Release tight hips, shoulders and back, and walk out feeling longer, lighter and looser.",
    term: "First visit only. One per person.",
  },
  {
    tone: "navy",
    amount: "On us",
    sleeve: "complimentary",
    title: "Red-light session",
    text: `Red light is usually part of our Photobiotic Assisted Stretching sessions. As a Rosso customer, it comes included with your $${INTRO_SESSION.price} Revive Stretch.`,
    term: `Included with your $${INTRO_SESSION.price} Revive Stretch. Rosso customers only.`,
  },
  {
    tone: "blue",
    amount: "Free",
    sleeve: "10 minutes",
    title: "Recovery experience",
    text: "Add a complimentary 10-minute taste of our Recovery Lounge to your first qualifying booking. A short reset for body and mind before you head back to your day.",
    term: "Subject to availability. Request when booking.",
  },
] as const;

export const ROSSO_OFFERS_LEAD = "Buy a coffee or qualifying item at Rosso, collect your StretchFLEX card, and enjoy an introduction to recovery that is reserved for our neighbours.";

/** The panels' registration, in the TGA's accepted wording: under the red light offer. */
export const ROSSO_OFFERS_NOTE = ARTG_STATEMENT;

/** How it works, from the coffee to the stretch: each step fills the glass a little more. */
export const ROSSO_STEPS = {
  lead: "No apps, no sign-ups, no fuss. Just good coffee and a better-feeling body, a few steps apart.",
  steps: [
    { title: "Grab your coffee", text: "Purchase a coffee or qualifying item at Rosso Espresso and ask for your StretchFLEX card." },
    { title: "Scan the card", text: "Scan the QR code to land right here and unlock your neighbourhood offers." },
    { title: "Book your session", text: "Book online or call us. Bring the card along to your first visit." },
    { title: "Feel the difference", text: "Walk out moving better. Then complete a paid session and your next Rosso coffee is on us." },
  ],
};

/** The other way round: what a StretchFLEX client gets at Rosso. */
export const ROSSO_REWARD = {
  text: [
    "The partnership works both ways. Every StretchFLEX client who completes a paid session receives a Rosso Espresso reward card at reception.",
    "It is our way of saying thank you, and of making your recovery ritual feel complete: move well, refuel well, carry on with your day.",
  ],
  card: {
    title: "Your Rosso reward",
    when: "After every paid session",
    gets: [
      { title: "Regular coffee", text: "Complimentary. Your choice, made the Rosso way" },
      { title: "Protein bar or ball", text: "Vegan option available" },
    ],
    foot: "Present your reward card at Rosso Espresso. One reward per paid session.",
  },
};

/**
 * Inside the studio, as price cards like Goodlife's. The $45 first stretch is
 * open to every new client; what a Rosso customer gets on top is the red light
 * and the 10 minutes in the Recovery Lounge, so the two are shown side by side.
 * `everyone` is null where a new client without the card does not get it.
 */
export const ROSSO_INSIDE = {
  lead: "StretchFLEX is a premium assisted stretching and biohacking clinic in Trinity Arcade, Perth CBD. Every session is one-on-one, personalised and designed around how your body actually moves.",
  groups: [
    {
      id: "stretch",
      title: "Assisted Stretching",
      photo: { src: "/images/stretch/stretch-hip-extension.jpg", alt: "A StretchFLEX therapist guiding a client through an assisted hip extension stretch", position: "46% 34%" },
      name: "The Revive Stretch",
      meta: "30 min",
      text: "Hands-on, therapist-led stretching that goes further than you can on your own.",
      usually: USUALLY,
      everyone: `$${INTRO_SESSION.price}`,
      rosso: `$${INTRO_SESSION.price}`,
    },
    {
      id: "light",
      title: "Red-Light Therapy",
      photo: { src: "/wp-content/uploads/2026/06/StretchFLEX-123.webp", alt: "A client standing between two red light therapy panels", position: "50% 16%" },
      name: "Red-light session",
      meta: `With your $${INTRO_SESSION.price} Revive Stretch`,
      text: "Full-body LED panels, paired with stretching in our Photobiotic sessions.",
      usually: null,
      everyone: null,
      rosso: "Free",
    },
    {
      id: "lounge",
      title: "Recovery Lounge",
      photo: { src: "/wp-content/uploads/2025/11/Rapid-Rejuvenation.webp", alt: "A client relaxing in a recovery lounge chair wearing a mindfulness headset", position: "40% 45%" },
      name: "Recovery experience",
      meta: "10 min, subject to availability",
      text: "Compression, vagus nerve stimulation and guided mindfulness to reset fast.",
      usually: null,
      everyone: null,
      rosso: "Free",
    },
  ],
  note: "For new StretchFLEX clients, on a first visit. Bring the StretchFLEX card you picked up at Rosso Espresso. Prices in AUD, including GST.",
  membership: { title: "Love your first session?", text: "Weekly memberships keep the benefits going.", label: "See memberships", href: "/membership" },
};

/** The pop-up on /partnerships: the partnership in short. */
export const ROSSO_MODAL = {
  offers: [
    { tone: "red", amount: `$${INTRO_SESSION.price}`, sleeve: `usually ${USUALLY}`, title: "First Revive Stretch", text: "30 minutes, one-on-one. Open to every new client." },
    { tone: "navy", amount: "Free", sleeve: "red light", title: "Red-light session", text: "With that first stretch. Rosso customers only." },
    { tone: "blue", amount: "Free", sleeve: "10 minutes", title: "Recovery Lounge", text: "A short reset, subject to availability. Rosso customers only." },
  ],
  reward: {
    text: "A thank you after every paid session.",
    gets: [
      { title: "Regular coffee", text: "Your choice, made the Rosso way" },
      { title: "Protein bar or ball", text: "Vegan option available" },
    ],
    how: "Pick up your reward card at our reception and present it at Rosso Espresso.",
  },
  steps: [
    { title: "Grab your coffee", text: "Buy a coffee or qualifying item at Rosso and ask for your StretchFLEX card." },
    { title: "Scan the card", text: "The QR code brings you right here." },
    { title: "Book your session", text: "Online or by phone. Bring the card to your first visit." },
    { title: "Feel the difference", text: "After a paid session, your next Rosso coffee is on us." },
  ],
} as const;

export const ROSSO_CLOSE = {
  kicker: "Neighbours looking after neighbours",
  text: `Your first Revive Stretch is $${INTRO_SESSION.price}, with a complimentary red-light session included, plus a free 10-minute recovery experience. We are just a short walk from your cup.`,
};

/** The partnership's terms, as agreed (without the promo code, which is not used), grouped by what they are about. */
export const ROSSO_TERMS = [
  {
    title: "Your welcome offers",
    terms: [
      "The Rosso customer offers are available to new StretchFLEX clients who present a Rosso Espresso × StretchFLEX card.",
      `The $${INTRO_SESSION.price} Revive Stretch (usually ${USUALLY}) applies to the first visit only and is limited to one per person.`,
      `The complimentary red-light session is included with the $${INTRO_SESSION.price} Revive Stretch redeemed under this offer. Red light is otherwise only included with Photobiotic Assisted Stretching sessions.`,
      "The complimentary 10-minute recovery experience applies to the first qualifying booking and is subject to availability.",
      "Offers cannot be exchanged for cash, transferred, or combined with any other offer or partnership discount.",
    ],
  },
  {
    title: "Your Rosso reward",
    terms: [
      "The Rosso reward (one regular coffee and one protein bar or protein ball, vegan option available) is issued for each completed paid StretchFLEX session and must be redeemed at Rosso Espresso.",
    ],
  },
  {
    title: "Every visit",
    terms: [
      "Fresh socks are required at every StretchFLEX appointment. StretchFLEX grip socks are available at reception.",
      "StretchFLEX’s standard booking and cancellation policies apply. Both businesses may vary or end this partnership at any time.",
      "StretchFLEX is a trading name of Wellbeing Beyond Wellness Pty Ltd, ABN 42 687 612 611.",
    ],
  },
];
