import {
  CircleBenefits,
  CircleFaq,
  CircleFinal,
  CircleHero,
  CircleIntro,
  CircleMemberships,
  CirclePartners,
  CircleStarter,
  CircleSteps,
} from "@/components/pages/inner-circle/inner-circle";
import { JoinBar } from "@/components/pages/inner-circle/join-bar";
import { CIRCLE_SUMMARY } from "@/content/inner-circle";
import type { PageContent } from "./types";

/** /inner-circle: the StretchFLEX Inner Circle, our loyalty program (src/content/inner-circle.ts). */
export const page: PageContent = {
  seo: {
    title: "Inner Circle VIP Loyalty Program | StretchFLEX Perth CBD",
    description:
      "Join the StretchFLEX Inner Circle, Perth's VIP loyalty program for assisted stretching and recovery. Priority booking, member events, retreat invitations and exclusive partner rewards locally and abroad.",
    ogTitle: "The StretchFLEX Inner Circle | VIP Loyalty Program, Perth",
    ogDescription: CIRCLE_SUMMARY,
    image: "/images/inner-circle-og.jpg",
  },
  crumbs: [{ label: "Memberships", href: "/membership" }],
  blocks: [
    // Only the first screen is in the new look (the user's ask): it sits in the look's wrapper, the rest of the page is as it was.
    {
      type: "node",
      node: (
        <div className="hm hm-pg">
          <CircleHero />
        </div>
      ),
    },
    { type: "node", node: <CircleIntro /> },
    { type: "node", node: <CircleBenefits /> },
    { type: "node", node: <CirclePartners /> },
    { type: "node", node: <CircleSteps /> },
    { type: "node", node: <CircleMemberships /> },
    { type: "node", node: <CircleStarter /> },
    { type: "node", node: <CircleFaq /> },
    { type: "node", node: <CircleFinal /> },
    { type: "node", node: <JoinBar /> },
  ],
};
