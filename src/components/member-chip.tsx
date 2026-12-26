"use client";

import "@/styles/member-chip.css";
import { useEffect, useState } from "react";
import { MEMBER_PAGE } from "@/content/memberships";
import { MARK_EVENT, readMark, type Mark } from "@/lib/member-mark";

/**
 * In the header for a client who is signed in on the member page: their
 * initials with a green dot, one tap from their bookings and membership.
 * Nobody else sees anything here, so the header is as it was for them.
 *
 * It reads the note the member page leaves in this browser
 * (src/lib/member-mark.ts) and asks the server nothing, so no page is slowed
 * by it. While it shows, "Track your appointment" doesn't (the user's word, 26
 * December 2026; src/styles/member-chip.css): this opens the same person's
 * bookings, so a signed-in client has one way there, not two.
 */
export function MemberChip() {
  const [mark, setMark] = useState<Mark | null>(null);

  useEffect(() => {
    const read = () => setMark(readMark());
    read();
    window.addEventListener(MARK_EVENT, read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener(MARK_EVENT, read);
      window.removeEventListener("storage", read);
    };
  }, []);

  if (!mark) return null;
  const who = mark.name ? ` as ${mark.name}` : "";
  return (
    <a className="mchip" href={MEMBER_PAGE} aria-label={`Signed in${who}: your bookings`} title={`Signed in${who}: your bookings`}>
      <span aria-hidden="true">{mark.initials}</span>
    </a>
  );
}
