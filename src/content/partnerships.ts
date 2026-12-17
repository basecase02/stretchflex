import { GOODLIFE_INTRO, GOODLIFE_PATH, PRIVILEGES, type Fit } from "./goodlife";
import { ROSSO_INTRO, ROSSO_LOGO, ROSSO_OFFERS, ROSSO_PATH } from "./rosso";

/**
 * Every partnership, as /partnerships lists it: a photo, the partner's logo,
 * one line, what members get, and where it opens: a page of its own
 * (Goodlife) or a pop-up on /partnerships (Rosso Espresso). A new partnership
 * is one more entry here and its page or pop-up; a page also gets a link under
 * "Partnerships" in the menu (NAV in src/content/site.ts), a pop-up does not.
 */
export type Partnership = {
  slug: string;
  /** The partner's name, as they write it. */
  name: string;
  /** The partnership's own page, or "/partnerships#slug" for a pop-up on this one. */
  href: string;
  /**
   * The partner's logo, in its own colours and unchanged, with its size. The
   * card is white: `white` marks a logo that only comes in white, and is
   * then shown on a red label.
   */
  logo: { src: string; width: number; height: number; white?: boolean };
  photo: { src: string; alt: string; position?: string };
  title: string;
  summary: string;
  /** Set when the summary is to run edge to edge in full lines: its measured line widths (content/goodlife.ts). */
  fit?: Fit;
  perks: { amount: string; on: string }[];
};

export const PARTNERSHIPS: Partnership[] = [
  {
    slug: "goodlife",
    name: "Goodlife Health Clubs",
    href: GOODLIFE_PATH,
    logo: { src: "/images/partners/goodlife-health-clubs-line.svg", width: 593, height: 76 },
    photo: {
      src: "/images/stretch/stretch-hip-extension.jpg",
      alt: "A StretchFLEX therapist guiding a client through an assisted hip extension stretch",
    },
    title: "Train at Goodlife. Recover at StretchFLEX.",
    summary: GOODLIFE_INTRO.text,
    fit: GOODLIFE_INTRO.fit,
    perks: PRIVILEGES.map(({ amount, on }) => ({ amount, on: `off ${on}` })),
  },
  {
    slug: "rosso-espresso",
    name: "Rosso Espresso",
    href: ROSSO_PATH,
    logo: { ...ROSSO_LOGO, white: true },
    photo: {
      src: "/images/stretch/stretch-forward-fold.jpg",
      alt: "A StretchFLEX therapist guiding a client through an assisted forward fold",
      position: "62% 40%",
    },
    title: "Coffee meets recovery.",
    summary: ROSSO_INTRO.text,
    fit: ROSSO_INTRO.fit,
    perks: [
      { amount: ROSSO_OFFERS[0].amount, on: "your first Revive Stretch, usually $65" },
      { amount: "Free", on: "red light and 10-minute recovery for Rosso customers" },
      { amount: "Free", on: "a Rosso coffee after every paid StretchFLEX session" },
    ],
  },
];
