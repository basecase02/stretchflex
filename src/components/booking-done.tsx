"use client";

import { useEffect, useRef, useState } from "react";
import { whenText } from "@/components/book-flow";
import { ADDRESS, TRACK_LABEL, TRACK_URL } from "@/content/site";
import { ASKING_TYPES } from "@/lib/session-questions";

/** The booking as Acuity reported it once paid: its number is the client's booking reference. */
export type Done = { appointment: string; name: string; time?: string; typeId?: number };

/**
 * The last step of booking, in place of the scheduler as soon as Acuity says
 * the booking is made: it's confirmed, here is the booking reference (Acuity's
 * booking number, also in the confirmation email), and where to see the
 * booking later (the bookings page, src/app/my-bookings).
 */
export function BookingDone({ done, onAnother }: { done: Done; onAnother: () => void }) {
  const top = useRef<HTMLDivElement>(null);
  /**
   * The time as Acuity booked it. Usually the one chosen on the site, but if that had gone by the time
   * they paid, Acuity's page lets them choose another. Read back from the booking (allowed for a few
   * hours after booking, see api/gift/answers.ts); the chosen one stays if it can't be read.
   */
  const [time, setTime] = useState(done.time);
  useEffect(() => {
    fetch(`/api/gift/booking-questions?r=${encodeURIComponent(done.appointment)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { time?: string } | null) => j?.time && /^\d{4}-\d{2}-\d{2}T/.test(j.time) && setTime(j.time))
      .catch(() => {});
  }, [done.appointment]);

  useEffect(() => {
    const el = top.current;
    if (!el) return;
    const clear = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 96;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - clear - 70), behavior: reduce ? "auto" : "smooth" });
  }, []);

  return (
    <div className="sq sq--done done" ref={top} role="status">
      <p className="sq__tick" aria-hidden="true">
        ✓
      </p>
      <h2 className="sq__title">Booking confirmed</h2>
      <p className="done__what">
        <strong>{done.name}</strong>
        {time && <span>{whenText(time)}</span>}
      </p>
      <p className="done__ref">
        <span>Booking reference</span>
        <strong>{done.appointment}</strong>
      </p>
      <p className="sq__lead">Your confirmation email is on its way, with this reference and a link to see or change your booking.</p>
      {(!done.typeId || ASKING_TYPES.includes(done.typeId)) && (
        <p className="done__ask">
          <strong>Help your therapist prepare:</strong> a few questions about injuries and what you&rsquo;d like to work on, about a minute.{" "}
          <a href={`/before-your-session?r=${encodeURIComponent(done.appointment)}`}>Answer them now</a>
        </p>
      )}
      <div className="done__actions">
        <a className="btn btn--lg" href={`${TRACK_URL}?r=${encodeURIComponent(done.appointment)}`}>
          {TRACK_LABEL}
        </a>
        <button type="button" className="booking__all" onClick={onAnother}>
          Book another session
        </button>
      </div>
      <ul className="sq__bring" aria-label="Before your session">
        <li>
          <strong>Clean socks</strong> (compulsory; grip socks are $15 at reception)
        </li>
        <li>
          <strong>Clothes you can move in</strong>, like activewear
        </li>
        <li>
          <strong>Arrive 5 minutes early</strong> at {ADDRESS}
        </li>
      </ul>
    </div>
  );
}
