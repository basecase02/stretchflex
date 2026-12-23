import { MemberAccount } from "@/components/pages/membership/member-account";
import type { PageContent } from "./types";

/** /membership/account: any client signs in with their email and sees their bookings as Acuity has them; members also their membership, and can ask to cancel. */
export const page: PageContent = {
  noindex: true,
  seo: { title: "Your bookings | StretchFLEX", description: "Sign in with your email to see your StretchFLEX bookings, and your membership if you have one." },
  crumbs: [{ label: "Membership", href: "/membership" }],
  blocks: [{ type: "node", node: <MemberAccount /> }],
};
