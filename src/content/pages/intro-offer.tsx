import { IntroOffer } from "@/components/pages/intro/intro-offer";
import type { PageContent } from "./types";

/** /first-time-visitors/intro-offer: the $45 first Revive Stretch (client's page, December 2026). */
export const page: PageContent = {
  look: "new",
  seo: {
    title: "$45 First Assisted Stretch, Perth CBD | StretchFLEX",
    description:
      "New to StretchFLEX? Your first 30-minute, one-on-one assisted stretch is $45 (usually $65). Trinity Arcade, Perth CBD. Book online in 60 seconds.",
  },
  crumbs: [{ label: "First Time Visitors", href: "/first-time-visitors" }],
  sessions: ["revive-intro"],
  bookingTitle: "$45 first stretch",
  blocks: [{ type: "node", node: <IntroOffer /> }],
};
