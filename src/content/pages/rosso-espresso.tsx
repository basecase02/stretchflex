import { RossoClose, RossoHero, RossoInside, RossoOffers, RossoReward, RossoSteps, RossoTerms, RossoWhy } from "@/components/pages/rosso/rosso";
import type { PageContent } from "./types";

/**
 * HIDDEN for now: the partnership is a pop-up on /partnerships instead
 * (components/pages/rosso/rosso-modal.tsx). To bring this full page back, add
 *   "/partnerships/rosso-espresso": rossoEspresso
 * to PAGES in ./index.ts and a src/app/partnerships/rosso-espresso/page.tsx
 * like Goodlife's, then point ROSSO_PATH (src/content/rosso.ts) and the menu
 * (NAV in src/content/site.ts) at it.
 */
export const page: PageContent = {
  seo: {
    title: "Rosso Espresso x StretchFLEX Partnership | Perth CBD",
    description:
      "Coffee meets recovery. Rosso Espresso customers get their first Revive Stretch for $45 with a red light session on us. StretchFLEX clients get a Rosso coffee.",
  },
  crumbs: [{ label: "Partnerships", href: "/partnerships" }],
  blocks: [
    { type: "node", node: <RossoHero /> },
    { type: "node", node: <RossoWhy /> },
    { type: "node", node: <RossoOffers /> },
    { type: "node", node: <RossoSteps /> },
    { type: "node", node: <RossoReward /> },
    { type: "node", node: <RossoInside /> },
    { type: "node", node: <RossoClose /> },
    { type: "node", node: <RossoTerms /> },
  ],
};
