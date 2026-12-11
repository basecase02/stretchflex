"use client";

import "@/styles/booking.css";
import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { PhoneIcon } from "@/components/icons";
import { SessionPicker } from "@/components/session-picker";
import { TherapistCard } from "@/components/therapist-card";
import { TherapistPicker } from "@/components/therapist-picker";
import { ACUITY_URL, BOOKABLE, INTRO_SESSION, PHONE, THERAPISTS, type TherapistId } from "@/content/site";
import { isFrom, readBooked, trackCheckout, trackPurchase } from "@/lib/track";

/** The gender question is asked once each therapist has a calendar in Acuity. */
const ASKS = Object.values(THERAPISTS).every((t) => t.calendarId);

/**
 * The Acuity scheduler, inside the site. Its look (fonts, colours, buttons)
 * is set in Acuity under Scheduling Page → Styles and Advanced CSS, so it
 * matches the pages around it.
 *
 * A session's "Book" button links here with ?session=<id>; the scheduler then
 * opens straight on that session's calendar, with a way back to every session.
 * Before it opens, the visitor picks a session (SessionPicker) and, if there
 * is stretching in it, is matched with a therapist (TherapistPicker).
 * Acuity's embed script grows the frame to fit each step, so the page scrolls,
 * not the frame.
 */
export function BookingEmbed() {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [therapistId, setTherapistId] = useState<TherapistId | null>(null);
  const withRef = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);

  // The query string is read in the browser, so this page stays static.
  useEffect(() => {
    const read = () => setSessionId(new URLSearchParams(window.location.search).get("session"));
    read();
    setReady(true);
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);

  const session = BOOKABLE.find((s) => s.id === sessionId && s.acuityId);
  const needsTherapist = ASKS && !!session && !session.noStretch;
  const therapist = needsTherapist && therapistId ? THERAPISTS[therapistId] : null;
  const src = `${ACUITY_URL}${session ? `&appointmentType=${session.acuityId}` : ""}${
    therapist ? `&calendarID=${therapist.calendarId}` : ""
  }&ref=embedded_csp`;

  // The question has gone from the page, so the keyboard's place and the view
  // move to what replaced it (on a phone the card would be off the top).
  useEffect(() => {
    if (!therapistId) return;
    withRef.current?.focus({ preventScroll: true });
    withRef.current?.scrollIntoView({ block: "start" });
  }, [therapistId]);

  // For the ads: a session was picked…
  useEffect(() => {
    if (session) trackCheckout({ id: session.id, name: session.name, value: session.price });
  }, [session]);

  // …and a booking was made (Acuity says so from inside its frame).
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const booked = isFrom(event.source, frame.current) ? readBooked(event.data) : null;
      if (!booked) return;
      // Acuity calls the $45 offer "First Visit: The Revive Stretch ($45)".
      const known = /^first visit/i.test(booked.name) ? INTRO_SESSION : BOOKABLE.find((s) => s.name === booked.name);
      const id = known?.id ?? booked.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      trackPurchase({ id, name: booked.name, value: booked.value ?? known?.price ?? 0 }, booked.order, booked.appointment);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const pick = (id: string) => {
    window.history.pushState(null, "", `${window.location.pathname}?session=${id}`);
    setSessionId(id);
  };

  const showAll = () => {
    window.history.pushState(null, "", window.location.pathname);
    setSessionId(null);
  };

  return (
    <section id="book" className="blk panel booking">
      <div className="wrap booking__wrap">
        <header className="booking__head">
          <div>
            <p className="booking__label">Book online</p>
            <h1 className="booking__title">Book your session</h1>
          </div>
          <p className="booking__note">Private, one-on-one · Instant email confirmation · Free reschedule with 48 hours notice</p>
        </header>

        {/* What to know before booking, above the scheduler (the full list is under it). */}
        <ul className="booking__before" aria-label="Before you book">
          <li>
            <strong>Socks are compulsory:</strong> bring a clean, unworn pair (grip socks $15 at reception)
          </li>
          <li>
            <strong>Health:</strong> tell us about any injuries or conditions in your booking
          </li>
          <li>
            <strong>Changes:</strong> 48 hours notice for a full refund (<a href="/refund-and-cancellation-policy">policy</a>)
          </li>
        </ul>

        <div className="booking__bar" aria-live="polite">
          {session ? (
            <>
              <p className="booking__picked">
                <span className="booking__label">Booking</span>
                <strong>{session.name}</strong>
                <span className="booking__meta">
                  {session.duration} · ${session.price}
                  {session.bookNote ? ` · ${session.bookNote}` : ""}
                </span>
              </p>
              <button type="button" className="booking__all" onClick={showAll}>
                See all sessions
              </button>
            </>
          ) : (
            <p className="booking__picked booking__picked--hint">Choose your session, then a time that suits you.</p>
          )}
        </div>

        {therapist && therapistId ? (
          <div className="booking__with" ref={withRef} tabIndex={-1}>
            <TherapistCard id={therapistId}>
              <a className="with__call" href={PHONE.href} aria-label={`Call us on ${PHONE.label}`}>
                <PhoneIcon />
                <span>
                  <span className="with__call-words">Call us on </span>
                  <strong>{PHONE.label}</strong>
                </span>
              </a>
              <button type="button" className="booking__change" onClick={() => setTherapistId(null)}>
                Change answer
              </button>
            </TherapistCard>
          </div>
        ) : null}

        <div className="booking__frame">
          {ready && ASKS && !session ? (
            <SessionPicker onPick={pick} />
          ) : needsTherapist && !therapist ? (
            <TherapistPicker onPick={setTherapistId} />
          ) : ready ? (
            <iframe
              key={src}
              ref={frame}
              src={src}
              title={session ? `Book ${session.name}` : "Book a StretchFLEX session"}
              width="100%"
              height="1000"
              allow="payment"
              loading="eager"
              // Acuity scrolls the page to the top of the scheduler at each step; this keeps that top clear of the fixed header.
              data-offset-top="-96"
            />
          ) : (
            <div className="booking__loading" aria-hidden="true" />
          )}
        </div>

        <p className="booking__help">
          Trouble booking? Call us on <a href={PHONE.href}>{PHONE.label}</a>, Monday to Friday 8:30 am to 5:30 pm.
        </p>
      </div>
      <Script src="https://embed.acuityscheduling.com/js/embed.js" strategy="afterInteractive" />
    </section>
  );
}
