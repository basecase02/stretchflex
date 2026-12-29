import { SenseClaim, SenseExperience, SenseHero, SenseJourney, SensePrivileges, SenseRates } from "@/components/pages/sense/sense";
import type { PageContent } from "./types";

/** /partnerships/sense-dhara-dhevi: the Sense Dhara Dhevi Wellness Club partnership (src/content/sense.ts). */
export const page: PageContent = {
  look: "new",
  seo: {
    title: "Sense Dhara Dhevi Wellness Club x StretchFLEX | Chiang Mai",
    description:
      "Recover in Perth. Restore in Thailand. StretchFLEX Inner Circle members save 20% on all treatments at Sense Dhara Dhevi Wellness Club, Chiang Mai.",
  },
  crumbs: [{ label: "Partnerships", href: "/partnerships" }],
  blocks: [
    { type: "node", node: <SenseHero /> },
    { type: "node", node: <SensePrivileges /> },
    { type: "node", node: <SenseJourney /> },
    { type: "node", node: <SenseExperience /> },
    { type: "node", node: <SenseRates /> },
    { type: "node", node: <SenseClaim /> },
  ],
};
