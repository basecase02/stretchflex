"use client";

import { usePathname } from "next/navigation";
import { CalendarIcon, PhoneIcon } from "@/components/icons";
import { BOOK_URL, INTRO_OFFER_URL, PHONE } from "@/content/site";

/**
 * The two things people come to do, always one tap away in the bottom-right
 * corner: call the studio, or book a session, plus the $45 first-visit
 * offer for newcomers. On phones the offer takes Book's place (Book is in the
 * header); on the offer's own page the offer pill goes and Book stays. On
 * service pages the booking bar takes over while it is showing (see
 * blocks.css), so they never stack.
 */
export function QuickActions() {
  const onOffer = usePathname()?.startsWith(INTRO_OFFER_URL) ?? false;
  return (
    <div className="quick" role="group" aria-label="Book or call">
      <a className="quick__call" href={PHONE.href} aria-label={`Call StretchFLEX on ${PHONE.label}`}>
        <PhoneIcon />
      </a>
      {onOffer ? null : (
        <a className="quick__offer" href={INTRO_OFFER_URL} aria-label="First visit? Your first stretch is $45">
          <strong>$45</strong>
          <span>first stretch</span>
        </a>
      )}
      <a className={onOffer ? "quick__book" : "quick__book quick__book--desktop"} href={BOOK_URL}>
        <CalendarIcon />
        <span>Book</span>
      </a>
    </div>
  );
}
