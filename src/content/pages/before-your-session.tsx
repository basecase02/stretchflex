import { BeforeYourSession } from "@/components/before-your-session";
import type { PageContent } from "./types";

/** /before-your-session: the questions for the therapist, from the link in the booking confirmation and emails. Kept out of search results. */
export const page: PageContent = {
  blocks: [{ type: "node", node: <BeforeYourSession /> }],
  seo: { title: "Before your session | StretchFLEX", description: "A few questions so your therapist can tailor your session." },
  noindex: true,
};
