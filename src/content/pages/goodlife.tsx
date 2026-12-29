import { GoodlifeClaim, GoodlifeHero, GoodlifeJourney, GoodlifePrivileges, GoodlifeRates } from "@/components/pages/goodlife/goodlife";
import type { PageContent } from "./types";

/** /partnerships/goodlife: the Goodlife Health Clubs partnership (src/content/goodlife.ts). */
export const page: PageContent = {
  look: "new",
  seo: {
    title: "Goodlife Health Clubs x StretchFLEX Partnership | Perth CBD",
    description:
      "Train at Goodlife Brookfield Place, recover at StretchFLEX. Goodlife members save 50% on their first StretchFLEX session and 20% on every visit.",
  },
  crumbs: [{ label: "Partnerships", href: "/partnerships" }],
  blocks: [
    { type: "node", node: <GoodlifeHero /> },
    { type: "node", node: <GoodlifePrivileges /> },
    { type: "node", node: <GoodlifeJourney /> },
    { type: "node", node: <GoodlifeRates /> },
    { type: "node", node: <GoodlifeClaim /> },
  ],
};
