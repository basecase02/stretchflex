import { ParkingAccess, ParkingDoor, ParkingList, ParkingMap, ParkingPick, ParkingSaturday, ParkingWays } from "@/components/pages/utility/parking";
import { TO_STUDIO } from "@/content/parking";
import { BOOK_URL } from "@/content/site";
import type { PageContent } from "./types";

/**
 * /contact-us/parking-and-directions: car parks near the studio, with prices,
 * walking times and Google Maps links, then train, bus and taxi. The studio's
 * own page (Ray, 1 January 2027), words as written; linked from "Visit" on
 * the Contact page only, not from the menu.
 */
export const page: PageContent = {
  look: "new",
  seo: {
    title: "Parking and Directions | StretchFLEX Perth CBD",
    description: "Find easy parking near StretchFLEX in Trinity Arcade, Perth CBD. Compare car parks, prices and walking times, with one-tap Google Maps directions.",
  },
  blocks: [
    {
      type: "hero",
      crumbs: [{ label: "Contact us", href: "/contact-us" }],
      kicker: "Arrive relaxed",
      title: "Parking and directions",
      intro: "No laps of the city looking for a car park. Pick the option that suits you, tap the link, and Google Maps will guide you there.",
      actions: [
        { label: "Find a car park", href: "#car-parks" },
        { label: "Directions to our door", href: TO_STUDIO, tone: "line" },
      ],
      // The home page's hero photo (the user's word, 1 January 2027).
      image: {
        src: "/images/stretch/studio-neck-release.jpg",
        alt: "A StretchFLEX therapist guiding a client through an assisted stretch in the Perth CBD studio",
      },
    },
    { type: "node", node: <ParkingPick /> },
    { type: "node", node: <ParkingMap /> },
    { type: "node", node: <ParkingList /> },
    { type: "node", node: <ParkingSaturday /> },
    { type: "node", node: <ParkingWays /> },
    { type: "node", node: <ParkingAccess /> },
    { type: "node", node: <ParkingDoor /> },
    {
      type: "cta",
      title: "Parking sorted. Ready to book?",
      hand: "book?",
      body: "Choose your session online, or call us on 0432 569 077.",
      actions: [
        { label: "Book your session", href: BOOK_URL },
        { label: "Call us", href: "tel:+61432569077", tone: "light" },
      ],
    },
  ],
};
