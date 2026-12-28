"use client";

import "@/styles/member-chip.css";
import { useEffect, useState } from "react";
import { MEMBER_PAGE } from "@/content/memberships";
import { MARK_EVENT, readMark, type Mark } from "@/lib/member-mark";

/**
 * In the header. Signed out: a "Member log in" button beside Track and Book
 * (the user's word, 28 December 2026: members couldn't find where to log in),
 * a round icon where the bar has no room for the words. Signed in on the
 * member page: their initials with a green dot, one tap from their bookings
 * and membership.
 *
 * It reads the note the member page leaves in this browser
 * (src/lib/member-mark.ts) and asks the server nothing, so no page is slowed
 * by it. While it shows, "Track your appointment" doesn't (the user's word, 26
 * December 2026; src/styles/member-chip.css): this opens the same person's
 * bookings, so a signed-in client has one way there, not two.
 */
export function MemberChip() {
  const [mark, setMark] = useState<Mark | null>(null);
  // Until this browser's note has been read, the button keeps its place but isn't shown: a signed-in member never sees it flash.
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const read = () => (setMark(readMark()), setReady(true));
    read();
    window.addEventListener(MARK_EVENT, read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener(MARK_EVENT, read);
      window.removeEventListener("storage", read);
    };
  }, []);

  if (!mark)
    return (
      <a className={`mlogin${ready ? "" : " is-wait"}`} href={MEMBER_PAGE} aria-label="Member log in" title="Member log in">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="8" r="4" />
          <path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" />
        </svg>
        <span className="mlogin__full" aria-hidden="true">
          Member log in
        </span>
        <span className="mlogin__short" aria-hidden="true">
          Log in
        </span>
      </a>
    );
  const who = mark.name ? ` as ${mark.name}` : "";
  return (
    <a className="mchip" href={MEMBER_PAGE} aria-label={`Signed in${who}: your bookings`} title={`Signed in${who}: your bookings`}>
      <span aria-hidden="true">{mark.initials}</span>
    </a>
  );
}
