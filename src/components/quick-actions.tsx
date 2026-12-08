import { CalendarIcon, PhoneIcon } from "@/components/icons";
import { BOOK_URL, INTRO_OFFER_URL, PHONE } from "@/content/site";

/**
 * The two things people come to do, always one tap away in the bottom-right
 * corner: call the studio, or book a session, plus the $45 first-visit
 * offer for newcomers (hidden on the offer's own page). On service pages the
 * booking bar takes over while it is showing (see blocks.css), so they never
 * stack.
 */
export function QuickActions() {
  return (
    <div className="quick" role="group" aria-label="Book or call">
      <a className="quick__call" href={PHONE.href} aria-label={`Call StretchFLEX on ${PHONE.label}`}>
        <PhoneIcon />
      </a>
      <a className="quick__offer" href={INTRO_OFFER_URL} aria-label="First visit? Your first stretch is $45">
        <strong>$45</strong>
        <span>first stretch</span>
      </a>
      <a className="quick__book" href={BOOK_URL}>
        <CalendarIcon />
        <span>Book</span>
      </a>
    </div>
  );
}
