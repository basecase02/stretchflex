"use client";

import "@/styles/booking.css";
import { useEffect, useState } from "react";
import { ADDRESS, PHONE } from "@/content/site";

/** One booking, as /api/gift/my-bookings sends it (api/gift/my-bookings.ts). */
type Row = { id: string; session: string; time: string; minutes: number; canceled: boolean; change?: string };
type Found = { firstName: string; asked: string; bookings: Row[] };

const PERTH = "Australia/Perth";
const ID = /^\d{1,12}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DIRECTIONS = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`StretchFLEX, ${ADDRESS}`)}`;

/** Acuity writes times as 2027-01-05T14:30:00+0800. */
const stamp = (time: string) => new Date(time.replace(/([+-]\d{2})(\d{2})$/, "$1:$2"));
const fmt = (time: string, options: Intl.DateTimeFormatOptions) => stamp(time).toLocaleString("en-AU", { timeZone: PERTH, ...options });

/** A calendar file for the booking (Apple, Google and Outlook calendars all open it). */
function calendarFile(b: Row): string {
  const z = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const start = stamp(b.time);
  const end = new Date(start.getTime() + (b.minutes || 30) * 60_000);
  const text = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`);
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//StretchFLEX//Bookings//EN", "METHOD:PUBLISH",
    "BEGIN:VEVENT", `UID:acuity-${b.id}@stretchflex.au`, `DTSTAMP:${z(new Date())}`, `DTSTART:${z(start)}`, `DTEND:${z(end)}`,
    `SUMMARY:${text(`${b.session} at StretchFLEX`)}`, `LOCATION:${text(ADDRESS)}`,
    `DESCRIPTION:${text(`Booking reference ${b.id}. Bring a clean pair of socks. Questions? Call ${PHONE.label}.`)}`,
    "END:VEVENT", "END:VCALENDAR",
  ];
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(lines.join("\r\n"))}`;
}

/**
 * The bookings page (/my-bookings): a client's bookings, found by the booking
 * reference shown after payment and in every email, with the email they booked
 * with. The link in the emails (?r=…&k=…) opens it straight away. Each booking
 * can be changed or cancelled on Acuity's own page until 24 hours before, added
 * to a calendar, or found on a map.
 *
 * No <form>, so the ad pixels on the page don't read what is typed here.
 */
export function MyBookings() {
  const [ref, setRef] = useState("");
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"ready" | "asking" | "loading" | "found">("ready");
  const [error, setError] = useState("");
  const [found, setFound] = useState<Found | null>(null);

  const look = async (query: string) => {
    setState("loading");
    setError("");
    try {
      const res = await fetch(`/api/gift/my-bookings?${query}`);
      const data = (await res.json().catch(() => ({}))) as Found & { error?: string };
      if (!res.ok) throw new Error(data.error || `We couldn't load your bookings. Please try again, or call us on ${PHONE.label}.`);
      setFound(data);
      setState("found");
    } catch (e) {
      setError((e as Error).message);
      setState("asking");
    }
  };

  // From the confirmation (?r=) the reference is filled in; from an email (?r=&k=) the bookings load at once.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const r = (q.get("r") ?? "").trim();
    const k = (q.get("k") ?? "").trim();
    if (ID.test(r)) setRef(r);
    if (ID.test(r) && k) look(new URLSearchParams({ r, k }).toString());
    else setState("asking");
  }, []);

  const submit = () => {
    const r = ref.trim().replace(/^#/, "");
    const e = email.trim();
    if (!ID.test(r)) return setError("Check your booking reference: it's the number in your confirmation email.");
    if (!EMAIL.test(e)) return setError("Check your email address.");
    look(new URLSearchParams({ r, e }).toString());
  };

  const again = () => {
    window.history.replaceState(null, "", window.location.pathname);
    setFound(null);
    setRef("");
    setEmail("");
    setError("");
    setState("asking");
  };

  const now = Date.now();
  const upcoming = found?.bookings.filter((b) => !b.canceled && stamp(b.time).getTime() > now) ?? [];
  const others = found?.bookings.filter((b) => !upcoming.includes(b)) ?? [];

  return (
    <section className="blk panel booking">
      <div className="wrap booking__wrap">
        <header className="booking__head">
          <div>
            <p className="booking__label">StretchFLEX</p>
            <h1 className="booking__title">Your bookings</h1>
          </div>
          <p className="booking__note">Change or cancel online until 24 hours before your session</p>
        </header>

        <div className="booking__frame">
          {state === "ready" || state === "loading" ? (
            <div className="bf" aria-live="polite">
              <div className="bf__wait" aria-hidden="true" />
              <p className="sr-only">Loading your bookings</p>
            </div>
          ) : state === "asking" ? (
            <div className="bf mb">
              <h2 className="pick__title">Find your bookings</h2>
              <p className="bf__lead">Your booking reference is the number in your confirmation email. Use the email you booked with.</p>
              <div className="bf__fields mb__fields">
                <label className="bf__field">
                  <span>Booking reference</span>
                  <input
                    name="mb-ref"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={14}
                    value={ref}
                    onChange={(e) => (setRef(e.target.value), setError(""))}
                    onKeyDown={(e) => e.key === "Enter" && submit()}
                  />
                </label>
                <label className="bf__field">
                  <span>Email</span>
                  <input
                    name="mb-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    maxLength={120}
                    value={email}
                    onChange={(e) => (setEmail(e.target.value), setError(""))}
                    onKeyDown={(e) => e.key === "Enter" && submit()}
                  />
                </label>
              </div>
              {error && (
                <p className="sq__alert" role="alert">
                  {error}
                </p>
              )}
              <button type="button" className="btn btn--lg mb__go" onClick={submit}>
                Show my bookings
              </button>
              <p className="bf__small">
                Can&rsquo;t find your reference? Call us on <a href={PHONE.href}>{PHONE.label}</a>.
              </p>
            </div>
          ) : (
            <div className="bf mb">
              <h2 className="pick__title">{found?.firstName ? `Hi ${found.firstName}` : "Your bookings"}</h2>
              {upcoming.length === 0 ? (
                <p className="bf__lead">You have no upcoming bookings.</p>
              ) : (
                <p className="bf__lead">
                  {upcoming.length === 1 ? "Your next session" : `Your next ${upcoming.length} sessions`} at {ADDRESS}.
                </p>
              )}
              <ul className="mb__list">
                {[...upcoming, ...others].map((b) => (
                  <Booking key={b.id} b={b} upcoming={upcoming.includes(b)} />
                ))}
              </ul>
              <div className="mb__after">
                <a className="btn" href="/book-your-session">
                  Book another session
                </a>
                <button type="button" className="booking__all" onClick={again}>
                  Look up another booking
                </button>
              </div>
            </div>
          )}
        </div>

        <p className="booking__help">
          Questions about a booking? Call us on <a href={PHONE.href}>{PHONE.label}</a>, Monday to Friday 8:30 am to 5:30 pm.
        </p>
      </div>
    </section>
  );
}

function Booking({ b, upcoming }: { b: Row; upcoming: boolean }) {
  const status = b.canceled ? "Cancelled" : upcoming ? "" : "Past";
  return (
    <li className={`mb__item${status ? " is-off" : ""}`}>
      <p className="mb__date" aria-hidden="true">
        <span>{fmt(b.time, { weekday: "short" })}</span>
        <strong>{fmt(b.time, { day: "numeric" })}</strong>
        <span>{fmt(b.time, { month: "short" })}</span>
      </p>
      <div className="mb__body">
        <p className="mb__name">
          {b.session}
          {status && <span className="mb__status">{status}</span>}
        </p>
        <p className="mb__when">
          {fmt(b.time, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}, {fmt(b.time, { hour: "numeric", minute: "2-digit" })}
          {b.minutes ? ` · ${b.minutes} min` : ""}
        </p>
        <p className="mb__ref">Reference {b.id}</p>
        {upcoming && (
          <div className="mb__actions">
            {b.change ? (
              <a className="booking__all mb__btn" href={b.change} target="_blank" rel="noopener">
                Change or cancel
              </a>
            ) : null}
            <a className="booking__all mb__btn" href={calendarFile(b)} download={`stretchflex-${b.id}.ics`}>
              Add to calendar
            </a>
            <a className="booking__all mb__btn" href={DIRECTIONS} target="_blank" rel="noopener">
              Directions
            </a>
          </div>
        )}
        {upcoming && !b.change && (
          <p className="mb__note">
            {stamp(b.time).getTime() - Date.now() < 24 * 3_600_000 ? "It's less than 24 hours away, so changes" : "Changes to this booking"} are by phone:{" "}
            <a href={PHONE.href}>{PHONE.label}</a>.
          </p>
        )}
      </div>
    </li>
  );
}
