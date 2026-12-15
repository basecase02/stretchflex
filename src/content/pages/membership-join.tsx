import { MembershipJoin } from "@/components/pages/membership/membership-join";
import type { PageContent } from "./types";

/** /membership/join: a membership's terms, then Acuity's checkout for it, on the site. */
export const page: PageContent = {
  noindex: true,
  seo: { title: "Join a membership | StretchFLEX", description: "Join a StretchFLEX membership: two professional sessions every week, billed weekly." },
  crumbs: [{ label: "Membership", href: "/membership" }],
  blocks: [{ type: "node", node: <MembershipJoin /> }],
};
