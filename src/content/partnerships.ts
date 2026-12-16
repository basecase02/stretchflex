import { GOODLIFE_INTRO, GOODLIFE_PATH, PRIVILEGES, type Fit } from "./goodlife";

/**
 * Every partnership, as /partnerships lists it: a photo, the partner's logo,
 * one line, what members get, and the partnership's own page. A new
 * partnership is one more entry here, a page of its own, and a link under
 * "Partnerships" in the menu (NAV in src/content/site.ts).
 */
export type Partnership = {
  slug: string;
  /** The partner's name, as they write it. */
  name: string;
  /** The partnership's own page. */
  href: string;
  /** The partner's logo for a white background, in its own colours and unchanged, with its size. */
  logo: { src: string; width: number; height: number };
  photo: { src: string; alt: string };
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
];
