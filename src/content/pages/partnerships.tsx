import { PartnershipList } from "@/components/pages/goodlife/partnerships";
import type { PageContent } from "./types";

/** /partnerships: every partnership, each with a short summary and a link to its own page. */
export const page: PageContent = {
  seo: {
    title: "Partnerships | StretchFLEX Perth CBD",
    description:
      "StretchFLEX partnerships in the Perth CBD, starting with Goodlife Health Clubs: what members of each get, and how to claim it.",
  },
  blocks: [{ type: "node", node: <PartnershipList /> }],
};
