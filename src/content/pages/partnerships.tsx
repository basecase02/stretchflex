import { PartnershipList } from "@/components/pages/goodlife/partnerships";
import type { PageContent } from "./types";

/** /partnerships: every partnership, each with a short summary and a link to its own page. */
export const page: PageContent = {
  look: "new",
  seo: {
    title: "Partnerships | StretchFLEX Perth CBD",
    description:
      "StretchFLEX partnerships with Goodlife Health Clubs, Sense Dhara Dhevi in Chiang Mai and Rosso Espresso: what members and customers get, and how it works.",
  },
  blocks: [{ type: "node", node: <PartnershipList /> }],
};
