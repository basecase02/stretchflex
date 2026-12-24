import { MyBookings } from "@/components/my-bookings";
import { MemberDoor } from "@/components/pages/membership/member-door";
import type { PageContent } from "./types";

/** /my-bookings: a client's bookings, by booking reference and email, or from the link in their emails. Kept out of search results. */
export const page: PageContent = {
  blocks: [{ type: "node", node: <MyBookings /> }, { type: "node", node: <MemberDoor /> }],
  seo: { title: "Your bookings | StretchFLEX", description: "See, change or cancel your StretchFLEX bookings." },
  noindex: true,
};
