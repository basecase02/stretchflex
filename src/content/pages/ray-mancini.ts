import { CTA_BAND } from "@/content/site";
import type { PageContent } from "./types";

/** Ray's own accounts (the ones linked from raymancini.au). */
export const RAY_SOCIAL = {
  website: "https://raymancini.au",
  instagram: "https://www.instagram.com/raymancini.com.au/",
  tiktok: "https://www.tiktok.com/@raymancini.au",
  youtube: "https://www.youtube.com/@TheSymbioticShift",
  linkedin: "https://www.linkedin.com/in/raymancini/",
};

/** Ray's referral page at TMRW (preventive health membership). */
const TMRW_URL = "https://www.startmytomorrow.com/ray-x-tmrw";

/**
 * /ray-mancini: our co-founder. Bio from Ray's email of 8 December 2026,
 * word for word. The sitewide schema's Person (#ray-mancini) points here.
 */
export const page: PageContent = {
  look: "new",
  seo: {
    title: "Ray Mancini - Co-founder | StretchFLEX",
    description:
      "Ray Mancini, co-founder of StretchFLEX: an AUSactive Level 3 registered professional with 25+ years helping people move better, recover faster and perform under pressure.",
  },
  sessions: ["revive-stretch", "prime-mobility-stretch", "ultimate-stretch"],
  bookingTitle: "Assisted Stretching",
  blocks: [
    {
      type: "hero",
      crumbs: [{ label: "About", href: "/about" }],
      kicker: "Co-founder",
      title: "Ray Mancini",
      facts: ["Lead Performance and Recovery Specialist"],
      intro:
        "Ray has spent more than 25 years helping people move better, recover faster and perform under pressure. An AUSactive registered professional since 2008, now at Level 3, he has worked with everyone from everyday clients to law enforcement and special forces units across six continents. That work gave him a rare understanding of how the body holds physical and mental stress, and what it takes to release it.",
      image: {
        src: "/images/team/ray-mancini-portrait.jpg",
        alt: "Ray Mancini, co-founder and Lead Performance and Recovery Specialist at StretchFLEX",
        portrait: true,
        ratio: 1066 / 1600,
        closeUp: "/images/team/ray-mancini-closeup.jpg",
      },
    },
    {
      type: "text",
      tone: "navy",
      title: "His approach",
      hand: "approach",
      body: [
        "As co-founder of StretchFLEX, Ray designed the studio's signature programs to bring that level of recovery to everyone. His sessions combine hands-on assisted stretching and mobility work with practical movement coaching and resonance breathing to settle the nervous system. Through the studio's Bio-Stacking approach, he also layers in targeted biohacking and recovery tools, built around each client's goals. The result: deep tension released, natural movement restored, and you leave feeling noticeably lighter and recharged.",
      ],
      actions: [{ label: "Explore the work", href: RAY_SOCIAL.website, tone: "light" }],
    },
    {
      type: "text",
      title: "Follow Ray's updates",
      hand: "updates",
      partner: {
        logo: "/images/partners/tmrw.png",
        href: TMRW_URL,
        label: "TMRW member and ambassador",
        name: "Ray × TMRW",
        body: "TMRW is preventive healthcare made personal: blood tests covering 150+ biomarkers, a plan shaped around your goals, and a clinical team to guide you. Ray joined to put clinical data behind 25 years of reading the body from the outside.",
      },
      actions: [{ label: "Join TMRW through Ray", href: TMRW_URL }],
    },
    { type: "cta", title: CTA_BAND.title, hand: CTA_BAND.hand, body: CTA_BAND.body },
  ],
};
