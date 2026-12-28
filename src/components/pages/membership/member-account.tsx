"use client";

import "@/styles/booking.css";
import "@/styles/membership-join.css";
import "@/styles/member-account.css";
import { useEffect, useRef, useState } from "react";
import { BOOKABLE, EMAIL, PHONE, TRACK_LABEL, TRACK_URL } from "@/content/site";
import { giveBookingPageGender } from "@/lib/gender-answer";
import { givenSignInEmail, setMark } from "@/lib/member-mark";
import { MemberBook } from "./member-book";
import { NamedCard } from "./named-card";
import { dayPart, daysOf, weekOfDay, type Week } from "./week-times";

/** As api/gift/membership.ts (memberView) sends it. */
type Membership = {
  id: string;
  plan: string;
  name: string;
  collection: string;
  price: string;
  status: "active" | "cancel-requested" | "stopped" | "cancelled";
  code: string;
  /** Paid on Square: the code is a new one each paid week (none in a week on hold or not paid). */
  weeklyCode?: boolean;
  joined: string;
  weeks: number;
  weeksPaid: number;
  term: string;
  termDone: boolean;
  cancelFrom: string;
  minimumEnd: string;
  weekEnds: string;
  cancelRequested: string;
  /** Notice given before the minimum term was finished: the day it ends. */
  cancelAt: string;
  paymentsLeft: number;
  nextPayment: string;
  hold: { from: string; to: string; resume: string; state: "booked" | "on" | "done"; canCancel: boolean } | null;
  /** The payment dates a hold can start on, and where each length would take it. */
  holdStarts: { day: string; label: string; ends: { days: number; to: string; resume: string }[] }[];
  /** `booked`: how many are booked with the membership in each open week (as Me.weeks). */
  sessions: { id: string; name: string; each: number; left: number | null; booked?: number[]; href: string }[];
};
/** `move`, `cancel`: booked with the membership, so its time is changed and it is cancelled on this page, inside its own week. */
type Booking = { id: number; when: string; at: number | null; day?: string; sessionId?: string; session: string; with: string; withCode: boolean; past: boolean; manage: string; move?: boolean; cancel?: boolean };
type Me = {
  email: string;
  firstName: string;
  name?: string;
  initials?: string;
  gender?: string;
  acuityDown: boolean;
  /** Today in Perth, the weeks open to book (Monday to Sunday: this one, and from its Sunday the next), and the day next week opens ("" once it has). */
  today?: string;
  weeks?: Week[];
  nextOpens?: string;
  memberships: Membership[];
  bookings: Booking[];
};
type Session = Membership["sessions"][number];

/** How many of a session can still be booked in an open week: no more than the plan gives a week, nor than the code has left. */
const roomIn = (s: Session, week: number) => {
  const room = Math.max(0, s.each - (s.booked?.[week] ?? 0));
  return s.left === null ? room : Math.min(room, s.left);
};

/** ?book=<session id>: the member page opens on booking that session (after signing in, if need be). */
const bookAsked = () => {
  try {
    const id = new URLSearchParams(window.location.search).get("book") ?? "";
    return BOOKABLE.some((s) => s.id === id && s.acuityId) ? id : "";
  } catch {
    return "";
  }
};

const API = "/api/gift/member";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const STATUS: Record<Membership["status"], string> = {
  active: "Active",
  "cancel-requested": "Cancelling",
  stopped: "Stopped",
  cancelled: "Ended",
};

async function call(path: string, body?: unknown): Promise<{ status: number; data: Record<string, unknown> }> {
  const res = await fetch(`${API}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "same-origin",
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, data };
}

const errorOf = (data: Record<string, unknown>, fallback: string) => (typeof data.error === "string" && data.error) || fallback;
/** When our server can't be reached or doesn't answer as itself. */
const UNREACHABLE = `We couldn’t reach StretchFLEX just now. Please try again, or call us on ${PHONE.label}.`;

/**
 * The client page (/membership/account), for every client: sign in with the email used to book
 * or join (a 6-digit code by email, no password), then their bookings as Acuity has them, each
 * with Acuity's own link to reschedule or cancel. Members also see each membership: the code,
 * sessions left this week, when the week resets, weekly payments made, the minimum term, and a
 * way to ask to cancel (the written notice the terms ask for). The studio then cancels in Acuity.
 *
 * A member books from here too, and is asked only the time (MemberBook, ./member-book.tsx):
 * "Book" beside a session their membership pays for, or a link here with ?book=<session id>.
 * While signed in, the site's header shows their initials on every page (src/lib/member-mark.ts).
 */
export function MemberAccount() {
  const [me, setMe] = useState<Me | null>(null);
  const [phase, setPhase] = useState<"loading" | "email" | "code" | "in">("loading");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  /** The session being booked ("" for none), kept in the address as ?book=, so Back closes it. */
  const [book, setBook] = useState("");
  /** The booking whose time is being changed (0 for none). */
  const [moving, setMoving] = useState(0);
  const codeInput = useRef<HTMLInputElement>(null);
  const emailInput = useRef<HTMLInputElement>(null);
  /** Counts sign-outs: an answer to a question asked before one is never shown after it. */
  const signOuts = useRef(0);

  /** Signed in: shown, and the header is told (their initials there, on every page). */
  const show = (now: Me) => {
    setMe(now);
    setMark({ initials: now.initials || now.firstName || now.email, name: now.firstName });
  };

  const load = async () => {
    const asked = signOuts.current;
    try {
      const { status, data } = await call("/me");
      if (asked !== signOuts.current) return;
      if (status === 200) {
        show(data as unknown as Me);
        setPhase("in");
        return;
      }
      // Not signed in (any more): the header stops saying so.
      if (status === 401) setMark(null);
      if (status === 429) setError(errorOf(data, "Too many requests. Please try again soon."));
    } catch {
      if (asked !== signOuts.current) return;
      setError("We couldn’t reach StretchFLEX just now. Check your connection and try again.");
    }
    setPhase("email");
  };

  useEffect(() => {
    load();
    setBook(bookAsked());
    // Straight from the Join page: the email they joined with is already filled in.
    const given = givenSignInEmail();
    if (EMAIL_RE.test(given)) setEmail((typed) => typed || given);
    const onPop = () => setBook(bookAsked());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openBook = (id: string) => {
    window.history.pushState(null, "", `${window.location.pathname}?book=${encodeURIComponent(id)}`);
    setBook(id);
  };
  const closeBook = () => {
    if (!moving) window.history.pushState(null, "", window.location.pathname);
    setBook("");
    setMoving(0);
    requestAnimationFrame(() => document.getElementById("account")?.scrollIntoView({ block: "start" }));
  };
  /** The running membership that pays for the session being booked, and that session in it. */
  const paying = book && me ? me.memberships.find((m) => isLive(m) && m.sessions.some((x) => x.id === book)) : undefined;
  const booking = paying?.sessions.find((x) => x.id === book);
  const weeks = me?.weeks ?? [];
  /** The open weeks that still have one of this session to book. */
  const roomy = booking ? weeks.filter((w, i) => !w.onHold && roomIn(booking, i) > 0) : [];
  const none =
    !booking || !paying || roomy.length
      ? ""
      : weeks.length && weeks.every((w) => w.onHold)
        ? `Your membership is on hold.${weeks[0].resume ? ` You can book again from ${weeks[0].resume}.` : ""}`
        : booking.left === 0 && (booking.booked?.[0] ?? 0) < booking.each
        ? `Your new sessions arrive with your next weekly payment${paying.weekEnds ? `, on ${paying.weekEnds}` : ""}.`
        : `You’ve booked ${booking.each === 2 ? "both of your" : booking.each === 1 ? "your" : `all ${booking.each} of your`} session${booking.each === 1 ? "" : "s"} for this week.${me?.nextOpens ? ` Next week opens to book on ${me.nextOpens}.` : ""}`;
  /** The booking being moved, while it can be. */
  const toMove = moving && me ? me.bookings.find((b) => b.id === moving && b.sessionId && b.day && typeof b.at === "number") : undefined;

  // The gender answer they gave when they joined goes to the booking page, which picks their therapist
  // from it (src/lib/gender-answer.ts): a member booking from here isn't asked it again. An answer
  // already given in this tab stays.
  useEffect(() => {
    giveBookingPageGender(me?.gender, true);
  }, [me]);

  useEffect(() => {
    if (phase === "code") codeInput.current?.focus();
    if (phase === "email") emailInput.current?.focus({ preventScroll: true });
  }, [phase]);

  const sendCode = async (again = false) => {
    const value = email.trim().toLowerCase();
    if (!EMAIL_RE.test(value)) return setError("Check your email address.");
    setBusy(true);
    setError("");
    setNote("");
    try {
      const { status, data } = await call("/code", { email: value });
      if (status !== 200) return setError(errorOf(data, UNREACHABLE));
      setEmail(value);
      setCode("");
      setPhase("code");
      if (again) setNote("A new code is on its way.");
    } catch {
      setError("We couldn’t reach StretchFLEX just now. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    const digits = code.replace(/\D/g, "");
    if (digits.length !== 6) return setError("Type the 6-digit code from the email.");
    setBusy(true);
    setError("");
    setNote("");
    try {
      const { status, data } = await call("/verify", { email, code: digits });
      if (status !== 200) return setError(errorOf(data, UNREACHABLE));
      setPhase("loading");
      await load();
    } catch {
      setError("We couldn’t reach StretchFLEX just now. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    signOuts.current += 1;
    setBusy(true);
    await call("/signout", {}).catch(() => {});
    setBusy(false);
    setMark(null);
    setMe(null);
    setCode("");
    setError("");
    setNote("");
    setPhase("email");
  };

  return (
    <section id="account" className="blk panel booking">
      <div className="wrap booking__wrap">
        <header className="booking__head">
          <div>
            <p className="booking__label">StretchFLEX</p>
            <h1 className="booking__title">{phase !== "in" ? "Members" : toMove ? "Change your time" : paying && booking ? "Book your session" : me?.memberships.length ? "Your membership" : "Your bookings"}</h1>
          </div>
          <p className="booking__note">Your bookings, and your membership if you have one, any time.</p>
        </header>

        {/* Booking as a member: laid out as the booking page is, its bar above its own frame. */}
        {phase === "in" && me && toMove ? (
          <MemberBook
            key={`move ${toMove.id}`}
            sessionId={toMove.sessionId!}
            plan=""
            weeks={[weekOfDay(toMove.day!, "This booking’s week")]}
            today={me.today ?? ""}
            none=""
            move={{ id: toMove.id, time: new Date(toMove.at!).toLocaleString("sv-SE", { timeZone: "Australia/Perth" }).replace(" ", "T") + "+0800", day: toMove.day! }}
            gender={me.gender ?? ""}
            onBooked={(now) => show(now as unknown as Me)}
            onSignedOut={() => ((signOuts.current += 1), setMark(null), setMe(null), setPhase("email"))}
            onClose={closeBook}
          />
        ) : phase === "in" && me && paying && booking ? (
          <MemberBook
            key={`${paying.id} ${booking.id}`}
            sessionId={booking.id}
            plan={paying.name}
            weeks={roomy}
            today={me.today ?? ""}
            none={none}
            gender={me.gender ?? ""}
            onBooked={(now) => show(now as unknown as Me)}
            onSignedOut={() => ((signOuts.current += 1), setMark(null), setMe(null), setPhase("email"))}
            onClose={closeBook}
          />
        ) : null}
        <div className="booking__frame" hidden={Boolean(phase === "in" && me && (toMove || (paying && booking)))}>
          {phase === "loading" ? (
            <div className="booking__loading" aria-hidden="true" />
          ) : phase === "in" && me && (toMove || (paying && booking)) ? null : phase === "in" && me ? (
            <Account me={me} onChange={show} onSignOut={signOut} onBook={openBook} onMove={setMoving} busy={busy} />
          ) : (
            <form
              className="macc macc--sign"
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                if (phase === "code") verify();
                else sendCode();
              }}
            >
              {phase === "email" ? (
                <>
                  <h2 className="macc__title">{book ? "Sign in to book" : "Member log in"}</h2>
                  <p className="macc__lead">
                    {book ? "Sign in once on this device. After that, booking is just picking a time. " : ""}Use the email you booked or joined with. We’ll email you a 6-digit code. No password needed.
                  </p>
                  <label className="bf__field">
                    <span>Email</span>
                    <input
                      ref={emailInput}
                      type="email"
                      name="email"
                      autoComplete="email"
                      inputMode="email"
                      maxLength={120}
                      value={email}
                      onChange={(e) => (setEmail(e.target.value), setError(""))}
                    />
                  </label>
                </>
              ) : (
                <>
                  <h2 className="macc__title">Check your email</h2>
                  <p className="macc__lead">
                    If <strong>{email}</strong> has a booking or membership with us, a code is on its way. It works for 10 minutes.
                  </p>
                  <label className="bf__field">
                    <span>6-digit code</span>
                    <input
                      ref={codeInput}
                      className="macc__code-input"
                      type="text"
                      name="code"
                      autoComplete="one-time-code"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={code}
                      onChange={(e) => (setCode(e.target.value.replace(/\D/g, "").slice(0, 6)), setError(""))}
                    />
                  </label>
                </>
              )}

              {error ? (
                <p className="sq__alert" role="alert">
                  {error}
                </p>
              ) : null}
              {note ? (
                <p className="macc__note" role="status">
                  {note}
                </p>
              ) : null}

              <button type="submit" className="btn btn--caps btn--red sq__save" disabled={busy}>
                {phase === "code" ? (busy ? "Signing in…" : "Sign in") : busy ? "Sending…" : "Email me a code"}
              </button>

              {phase === "code" ? (
                <p className="macc__links">
                  <button type="button" className="macc__link" onClick={() => sendCode(true)} disabled={busy}>
                    Send a new code
                  </button>
                  <button type="button" className="macc__link" onClick={() => (setPhase("email"), setError(""), setNote(""))} disabled={busy}>
                    Use another email
                  </button>
                </p>
              ) : (
                <ul className="macc__ways">
                  <li>
                    <span>
                      <strong>New here?</strong>
                      <a href="/membership">See memberships and join</a>
                    </span>
                  </li>
                  <li>
                    <span>
                      <strong>One booking, no membership?</strong>
                      <a href={TRACK_URL}>{TRACK_LABEL}</a>
                    </span>
                  </li>
                </ul>
              )}
            </form>
          )}
        </div>

        <p className="booking__help">
          Need help? Call us on <a href={PHONE.href}>{PHONE.label}</a>, Monday to Friday 8:30 am to 5:30 pm, or email <a href={EMAIL.href}>{EMAIL.label}</a>.
        </p>
      </div>
    </section>
  );
}

const PERTH = "Australia/Perth";
/** A time as the studio's clock has it, wherever the visitor is. */
const day = (ms: number, options: Intl.DateTimeFormatOptions) => new Date(ms).toLocaleString("en-AU", { timeZone: PERTH, ...options });
const isLive = (m: Membership) => m.status === "active" || m.status === "cancel-requested";

/**
 * Signed in, laid out as the bookings page is (MyBookings, .bf and .mb__* in booking.css): the
 * greeting, each membership in one card (its code and this week's sessions), the bookings as
 * date cards, then payments, pause and cancel, each in a box of its own.
 */
function Account({ me, onChange, onSignOut, onBook, onMove, busy }: { me: Me; onChange: (me: Me) => void; onSignOut: () => void; onBook: (session: string) => void; onMove: (booking: number) => void; busy: boolean }) {
  const [older, setOlder] = useState(false);
  const upcoming = me.bookings.filter((b) => !b.past);
  const past = me.bookings.filter((b) => b.past);
  const live = me.memberships.filter(isLive);
  // A member sees their week, Monday to Sunday, and books from their membership: no all-time list and no link to the public booking page.
  const weeks = live.length ? (me.weeks ?? []) : [];
  const inWeeks = (b: Booking) => weeks.some((w) => Boolean(b.day) && b.day! >= w.from && b.day! <= w.to);
  const later = upcoming.filter((b) => !inWeeks(b));
  const each = live.reduce((n, m) => n + m.sessions.reduce((k, s) => k + s.each, 0), 0);
  const card = (b: Booking) => <BookingCard key={b.id} b={b} onMove={onMove} onChange={onChange} />;
  const next = upcoming.find((b) => typeof b.at === "number");
  return (
    <div className="bf mb macc">
      <div className="macc__hi">
        <h2 className="pick__title">{me.firstName ? `Hi ${me.firstName}` : "Welcome back"}</h2>
        <button type="button" className="booking__all" onClick={onSignOut} disabled={busy}>
          Sign out
        </button>
      </div>
      {next && typeof next.at === "number" ? (
        <p className="bf__lead">
          Your next session is{" "}
          <strong>
            {day(next.at, { weekday: "long", day: "numeric", month: "long" })}, {day(next.at, { hour: "numeric", minute: "2-digit" })}
          </strong>
          .
        </p>
      ) : null}

      {me.acuityDown ? (
        <p className="macc__warn" role="status">
          We couldn’t reach our booking system just now, so sessions left and bookings may be missing. Please try again soon.
        </p>
      ) : null}

      {me.memberships.map((m) => (
        <Plan key={m.id} m={m} name={me.name || me.firstName || ""} weeks={weeks} nextOpens={me.nextOpens ?? ""} onBook={onBook} />
      ))}

      {weeks.length ? (
        <>
          {weeks.map((w, i) => {
            const mine = me.bookings.filter((b) => Boolean(b.day) && b.day! >= w.from && b.day! <= w.to).sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
            return (
              <section key={w.from} className="macc__sec mweek">
                <h3 className="macc__h">{w.name}</h3>
                <p className="mweek__range">{w.label}</p>
                {w.onHold ? (
                  <p className="mweek__rule">
                    <strong>You’re on hold.</strong> Nothing to book {w.name.toLowerCase()}.{w.resume ? ` Booking opens again on ${w.resume}.` : ""}
                  </p>
                ) : i === 0 && each ? (
                  <p className="mweek__rule">
                    <strong>
                      {each} session{each === 1 ? "" : "s"} a week.
                    </strong>{" "}
                    You can book this week’s days only, Monday to Sunday.
                  </p>
                ) : null}
                {w.onHold ? null : (
                <ol className="mweek__days" aria-label={`${w.name}, day by day`}>
                  {daysOf(w.from).map((d) => {
                    const on = mine.filter((b) => b.day === d);
                    return (
                      <li key={d} className={`mweek__day${d === me.today ? " is-today" : ""}${me.today && d < me.today ? " is-past" : ""}${on.length ? " is-booked" : ""}`}>
                        <span>{dayPart(d, { weekday: "short" })}</span>
                        <strong>{dayPart(d, { day: "numeric" })}</strong>
                        {on.map((b) => (
                          <em key={b.id}>{typeof b.at === "number" ? day(b.at, { hour: "numeric", minute: "2-digit" }).replace(":00", "").replace(" ", "") : "Booked"}</em>
                        ))}
                      </li>
                    );
                  })}
                </ol>
                )}
                {/* On hold: only a session already booked for the week still shows, so it can be cancelled. */}
                {mine.length ? <ul className="mb__list">{mine.map(card)}</ul> : me.acuityDown || w.onHold ? null : <p className="bf__lead">{i ? "Nothing booked for next week yet." : "Nothing booked this week yet."}</p>}
              </section>
            );
          })}
          <p className="macc__soft mweek__next">
            {me.nextOpens ? `Next week opens to book on ${me.nextOpens}. We’ll email you that morning.` : "Next week is open to book now."} Change or cancel a session until 24 hours before it. After that, call{" "}
            <a href={PHONE.href}>{PHONE.label}</a>.
          </p>
          {later.length ? (
            <section className="macc__sec">
              <h3 className="macc__h">Later bookings</h3>
              <ul className="mb__list">{later.map(card)}</ul>
            </section>
          ) : null}
        </>
      ) : (
        <section className="macc__sec">
          <h3 className="macc__h">Your bookings</h3>
          {upcoming.length ? <ul className="mb__list">{upcoming.map(card)}</ul> : me.acuityDown ? null : <p className="bf__lead">You have no sessions booked.</p>}
          <div className="macc__go">
            <a className="btn" href="/book-your-session">
              {upcoming.length ? "Book another session" : "Book a session"}
            </a>
            {past.length ? (
              <button type="button" className="booking__all" aria-expanded={older} onClick={() => setOlder(!older)}>
                {older ? "Hide past bookings" : `Show past bookings (${past.length})`}
              </button>
            ) : null}
          </div>
          {older && past.length ? <ul className="mb__list">{past.map(card)}</ul> : null}
          {upcoming.length ? (
            <p className="macc__soft">
              Change or cancel online until 24 hours before your session. After that, call <a href={PHONE.href}>{PHONE.label}</a>.
            </p>
          ) : null}
        </section>
      )}

      {live.map((m) => (
        <Manage key={m.id} m={m} named={live.length > 1} onChange={onChange} />
      ))}

      {me.memberships.length ? null : (
        <p className="macc__member">
          <strong>Two sessions every week, from $89.</strong> Members save up to $120 a week. <a href="/membership">See memberships</a>
        </p>
      )}

      <p className="macc__me">Signed in as {me.email}.</p>
    </div>
  );
}

/** One booking, as the bookings page draws it: the date block, the session, when, and the way to change it. */
function BookingCard({ b, onMove, onChange }: { b: Booking; onMove: (booking: number) => void; onChange: (me: Me) => void }) {
  const at = typeof b.at === "number" ? b.at : null;
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const unbook = async () => {
    setBusy(true);
    setError("");
    try {
      const { status, data } = await call("/unbook", { id: b.id });
      if (status === 200) return onChange(data as unknown as Me);
      setError(errorOf(data, "Something went wrong. Please call us."));
    } catch {
      setError("We couldn’t reach StretchFLEX just now. Please try again or call us.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className={`mb__item${b.past ? " is-off" : ""}`}>
      {at !== null ? (
        <p className="mb__date" aria-hidden="true">
          <span>{day(at, { weekday: "short" })}</span>
          <strong>{day(at, { day: "numeric" })}</strong>
          <span>{day(at, { month: "short" })}</span>
        </p>
      ) : null}
      <div className="mb__body">
        <p className="mb__name">
          {b.session}{" "}
          {b.past ? <span className="mb__status">Past</span> : b.withCode ? <span className="mb__status">Membership</span> : null}
        </p>
        <p className="mb__when">
          {at !== null ? `${day(at, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}, ${day(at, { hour: "numeric", minute: "2-digit" })}` : b.when}
        </p>
        {b.with ? <p className="mb__ref">With {b.with}</p> : null}
        {!b.past && b.manage ? (
          <div className="mb__actions">
            <a className="booking__all mb__btn" href={b.manage} target="_blank" rel="noopener">
              Change or cancel
            </a>
          </div>
        ) : null}
        {!b.past && (b.move || b.cancel) ? (
          asking ? (
            <>
              <p className="mb__note">
                <strong>Cancel this session?</strong> It goes back to your week, so you can book another time.
              </p>
              {error ? (
                <p className="sq__alert" role="alert">
                  {error}
                </p>
              ) : null}
              <div className="mb__actions">
                <button type="button" className="booking__all mb__btn" onClick={unbook} disabled={busy}>
                  {busy ? "Cancelling…" : "Yes, cancel it"}
                </button>
                <button type="button" className="booking__all mb__btn" onClick={() => (setAsking(false), setError(""))} disabled={busy}>
                  Keep it
                </button>
              </div>
            </>
          ) : (
            <div className="mb__actions">
              {b.move && b.sessionId ? (
                <button type="button" className="booking__all mb__btn" onClick={() => onMove(b.id)}>
                  Change time
                </button>
              ) : null}
              {b.cancel ? (
                <button type="button" className="booking__all mb__btn" onClick={() => setAsking(true)}>
                  Cancel
                </button>
              ) : null}
            </div>
          )
        ) : null}
        {!b.past && !b.manage && !b.move && !b.cancel ? (
          <p className="mb__note">
            {at !== null && at - Date.now() < 24 * 3_600_000 ? "It’s less than 24 hours away, so changes" : "Changes to this booking"} are by phone: <a href={PHONE.href}>{PHONE.label}</a>.
          </p>
        ) : null}
      </div>
    </li>
  );
}

/** A day for a dropdown, as "Wed 10 Feb 2027" (from "2027-02-10"); "" if it isn't a day. */
const shortDay = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d).replace(/,/g, "");
};

/** One membership in a card: what it is, the code, and the sessions left this week with a way to book each. */
function Plan({ m, name, weeks, nextOpens, onBook }: { m: Membership; name: string; weeks: Week[]; nextOpens: string; onBook: (session: string) => void }) {
  const [copied, setCopied] = useState(false);
  /** The code stays out of sight until it's asked for: booking from this page doesn't need it. */
  const [shown, setShown] = useState(false);
  const live = isLive(m);
  const onHold = m.status === "active" && m.hold?.state === "on";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(m.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  return (
    <article className="macc__card">
      <div className="macc__head">
        <p className="macc__art">
          {/* Their own name on their card. */}
          <NamedCard slug={m.plan} plan={m.name} name={name} sizes="(min-width: 720px) 148px, 96px" />
        </p>
        <div>
          <h3 className="macc__name">
            {m.name} membership{" "}
            <span className={`mb__status macc__status is-${m.status}`}>{onHold ? "On hold" : STATUS[m.status]}</span>
          </h3>
          {m.price ? <p className="macc__price">{m.price} a week</p> : null}
        </div>
      </div>

      {m.status === "stopped" ? (
        <p className="macc__say">
          This membership has stopped in our booking system, usually because a weekly payment didn’t go through. <a href={PHONE.href}>Call us</a> and we’ll sort it out.
        </p>
      ) : null}
      {m.status === "cancelled" ? (
        <p className="macc__say">
          This membership has ended. Thanks for being a member. Want to come back? <a href={`/membership#${m.plan}`}>See {m.name}</a>.
        </p>
      ) : null}

      {live ? (
        <div className="macc__split">
          <div>
            <h4 className="macc__label">{m.weeklyCode ? "This week’s code" : "Your membership code"}</h4>
            {m.code ? (
              <>
                <p className="macc__code-row">
                  <code aria-label={shown ? undefined : "Hidden"}>{shown ? m.code : "•".repeat(Math.max(6, m.code.length))}</code>
                  <button type="button" className="booking__all" onClick={() => setShown(!shown)} aria-pressed={shown}>
                    {shown ? "Hide" : "Show"}
                  </button>
                  <button type="button" className="booking__all" onClick={copy} aria-live="polite">
                    {copied ? "Copied" : "Copy"}
                  </button>
                </p>
                <p className="macc__soft">You don’t need it to book here. It’s yours only: please don’t share it with anyone.</p>
              </>
            ) : (
              <p className="macc__soft">
                {m.weeklyCode ? "No code right now. A new one arrives with each weekly payment." : "We can’t show your code right now. It’s in your welcome email. Please try again in a few minutes."}
              </p>
            )}
          </div>
          <div>
            <h4 className="macc__label">Your sessions</h4>
            <ul className="macc__sessions">
              {m.sessions.flatMap((s) =>
                (weeks.length ? weeks : [null]).map((w, i) => {
                  const when = (w?.name ?? "This week").toLowerCase();
                  const booked = s.booked?.[i] ?? 0;
                  const room = w?.onHold ? 0 : roomIn(s, i);
                  const arrives = m.weekEnds.replace(/ \d{4}$/, "");
                  return (
                    <li key={`${s.id} ${i}`}>
                      <span className="macc__what">
                        <strong>
                          {w?.onHold
                            ? `On hold ${when}`
                            : room
                              ? `${room} of ${s.each} left ${when}`
                              : booked >= s.each
                                ? `${s.each === 2 ? "Both" : `All ${s.each}`} booked ${when}`
                                : arrives
                                  ? `New sessions on ${arrives}, with your weekly payment`
                                  : "None to book right now"}
                        </strong>
                        <span>{s.name}</span>
                      </span>
                      {room ? (
                        <button type="button" className="btn macc__book" onClick={() => onBook(s.id)}>
                          Book<span className="sr-only"> {s.name}</span>
                        </button>
                      ) : null}
                    </li>
                  );
                }),
              )}
            </ul>
            <p className="macc__soft">
              {/* Asked to cancel inside the minimum term, with payments still to come: the weeks carry on, so this is not their last. */}
              {m.status === "cancel-requested" && m.weekEnds && !(m.cancelAt && m.paymentsLeft)
                ? `Your last week ends ${m.weekEnds}.`
                : `A week is Monday to Sunday. ${nextOpens ? `Next week opens to book on ${nextOpens}.` : "Next week is open to book now."} Unused sessions don’t carry over.`}
            </p>
          </div>
        </div>
      ) : null}
    </article>
  );
}

/** A running membership's payments, its one hold and cancelling: three boxes, always in view, never behind a tap. */
function Manage({ m, named, onChange }: { m: Membership; named: boolean; onChange: (me: Me) => void }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // The hold's own form: closed, open (choosing), or taking a booked hold back.
  const [holding, setHolding] = useState<"" | "choose" | "undo">("");
  const [holdDay, setHoldDay] = useState("");
  const [holdLength, setHoldLength] = useState(7);
  const [holdError, setHoldError] = useState("");
  const onHold = m.status === "active" && m.hold?.state === "on";
  const start = m.holdStarts.find((x) => x.day === holdDay) ?? m.holdStarts[0];
  const end = start?.ends.find((x) => x.days === holdLength) ?? start?.ends[0];

  const cancel = async () => {
    setBusy(true);
    setError("");
    try {
      const { status, data } = await call("/cancel", { id: m.id });
      if (status === 200) {
        setAsking(false);
        onChange(data as unknown as Me);
      } else setError(errorOf(data, "Something went wrong. Please call us."));
    } catch {
      setError("We couldn’t reach StretchFLEX just now. Please try again or call us.");
    } finally {
      setBusy(false);
    }
  };

  const hold = async (path: "/hold" | "/hold-cancel") => {
    setBusy(true);
    setHoldError("");
    try {
      const { status, data } = await call(path, path === "/hold" ? { id: m.id, from: start?.day, days: end?.days } : { id: m.id });
      if (status === 200) {
        setHolding("");
        onChange(data as unknown as Me);
      } else setHoldError(errorOf(data, "Something went wrong. Please call us."));
    } catch {
      setHoldError("We couldn’t reach StretchFLEX just now. Please try again or call us.");
    } finally {
      setBusy(false);
    }
  };

  // Payments, a label and its answer on each line.
  const pay: [string, string][] = [];
  if (m.status === "cancel-requested") {
    if (m.cancelAt && m.paymentsLeft) {
      pay.push(["Payments left", `${m.paymentsLeft} weekly payment${m.paymentsLeft === 1 ? "" : "s"}${m.price ? ` of ${m.price}` : ""}`], ["Last payment", m.cancelFrom], ["After that", "None"]);
    } else {
      pay.push(["Payments", `No more payments are taken${m.cancelAt ? "" : m.weekEnds ? ` after your last week ends, ${m.weekEnds}` : ""}`]);
    }
  } else if (onHold) {
    pay.push(["Now", "No payments while you’re on hold"], ["Starts again", `${m.hold?.resume ?? ""}${m.price ? `, ${m.price} a week` : ""}`]);
  } else {
    pay.push(["Each week", m.price ? `${m.price}, charged to your card automatically` : "Charged to your card automatically"]);
    if (m.nextPayment || m.weekEnds) pay.push(["Next payment", m.nextPayment || m.weekEnds]);
  }
  pay.push(
    ["Paid so far", m.termDone ? `${m.weeksPaid} weekly payment${m.weeksPaid === 1 ? "" : "s"}` : `${m.weeksPaid} of ${m.weeks} weekly payments`],
    ["Minimum term", m.termDone ? `${m.term}, complete` : `${m.term}, ends ${m.minimumEnd}`],
    ["Joined", m.joined],
  );

  return (
    <section className="macc__sec">
      <h3 className="macc__h">{named ? `${m.name}: payments, pause and cancel` : "Payments, pause and cancel"}</h3>
      <div className="macc__boxes">
        <div className="macc__box">
          <h4 className="mb__name">Payments</h4>
          <dl className="macc__facts">
            {pay.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>

        {m.status === "active" ? (
          <div className={`macc__box${holding ? " is-asking" : ""}`}>
            <h4 className="mb__name">
              Pause{" "}
              {m.hold && m.hold.state !== "done" ? <span className="mb__status macc__status">{m.hold.state === "on" ? "On hold" : "Hold booked"}</span> : null}
            </h4>
            {m.hold ? (
              m.hold.state === "done" ? (
                <p>
                  Your one hold has been used ({m.hold.from} to {m.hold.to}).
                </p>
              ) : holding === "undo" ? (
                <>
                  <p>
                    <strong>Cancel your hold?</strong> Your membership and weekly payments carry on as usual, and your hold stays yours to use another time.
                  </p>
                  {holdError ? (
                    <p className="sq__alert" role="alert">
                      {holdError}
                    </p>
                  ) : null}
                  <p className="macc__actions">
                    <button type="button" className="btn" onClick={() => hold("/hold-cancel")} disabled={busy}>
                      {busy ? "Sending…" : "Yes, cancel my hold"}
                    </button>
                    <button type="button" className="booking__all" onClick={() => (setHolding(""), setHoldError(""))} disabled={busy}>
                      Keep my hold
                    </button>
                  </p>
                </>
              ) : (
                <>
                  <dl className="macc__facts">
                    {m.hold.state === "on" ? (
                      <div>
                        <dt>On hold until</dt>
                        <dd>{m.hold.to}</dd>
                      </div>
                    ) : (
                      <>
                        <div>
                          <dt>From</dt>
                          <dd>{m.hold.from}</dd>
                        </div>
                        <div>
                          <dt>To</dt>
                          <dd>{m.hold.to}</dd>
                        </div>
                      </>
                    )}
                    <div>
                      <dt>Starts again</dt>
                      <dd>{m.hold.resume}</dd>
                    </div>
                  </dl>
                  <p className="macc__soft">No payments are taken while you’re on hold.</p>
                  {m.hold.canCancel ? (
                    <p className="macc__actions">
                      <button type="button" className="booking__all" onClick={() => setHolding("undo")}>
                        Cancel this hold
                      </button>
                    </p>
                  ) : null}
                </>
              )
            ) : start && end ? (
              holding === "choose" ? (
                <>
                  <p className="macc__fields">
                    <label>
                      <span>Start on</span>
                      <select value={start.day} onChange={(e) => setHoldDay(e.target.value)} disabled={busy}>
                        {/* Short, so the whole day fits the dropdown on the narrowest phone; it is written out in full under it. */}
                        {m.holdStarts.map((x) => (
                          <option key={x.day} value={x.day}>
                            {shortDay(x.day) || x.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <span>For</span>
                      <select value={end.days} onChange={(e) => setHoldLength(Number(e.target.value))} disabled={busy}>
                        {start.ends.map((x) => (
                          <option key={x.days} value={x.days}>
                            {x.days === 30 ? "30 days" : `${x.days / 7} week${x.days === 7 ? "" : "s"}`}
                          </option>
                        ))}
                      </select>
                    </label>
                  </p>
                  <p>
                    On hold <strong>{start.label}</strong> to <strong>{end.to}</strong>. No payments in that time; your next one is on {end.resume}.
                  </p>
                  {holdError ? (
                    <p className="sq__alert" role="alert">
                      {holdError}
                    </p>
                  ) : null}
                  <p className="macc__actions">
                    <button type="button" className="btn" onClick={() => hold("/hold")} disabled={busy}>
                      {busy ? "Sending…" : "Book my hold"}
                    </button>
                    <button type="button" className="booking__all" onClick={() => (setHolding(""), setHoldError(""))} disabled={busy}>
                      Not now
                    </button>
                  </p>
                </>
              ) : (
                <>
                  <p>You can put your membership on hold once, for up to 30 days. No payments while you’re on hold.</p>
                  <p className="macc__soft">It needs 7 days’ notice. Time on hold doesn’t count towards your minimum term.</p>
                  <p className="macc__actions">
                    <button type="button" className="booking__all" onClick={() => setHolding("choose")}>
                      Pause my membership
                    </button>
                  </p>
                </>
              )
            ) : (
              <p>
                One hold of up to 30 days. Ask in writing at least 7 days before: <a href={EMAIL.href}>email us</a> or call {PHONE.label}.
              </p>
            )}
          </div>
        ) : null}

        <div className={`macc__box${asking ? " is-asking" : ""}`}>
          <h4 className="mb__name">Cancel</h4>
          {m.status === "active" ? (
            asking ? (
              <>
                <p>
                  <strong>Cancel {m.name}?</strong>{" "}
                  {onHold ? (
                    <>You’re on hold, so it ends today. You won’t be charged again.</>
                  ) : (
                    <>
                      It ends {m.weekEnds ? `on ${m.weekEnds}` : "at the end of this week"}. You won’t be charged again, and you can still use this week’s sessions.
                    </>
                  )}
                </p>
                {error ? (
                  <p className="sq__alert" role="alert">
                    {error}
                  </p>
                ) : null}
                <p className="macc__actions">
                  <button type="button" className="btn macc__yes" onClick={cancel} disabled={busy}>
                    {busy ? "Sending…" : "Yes, cancel"}
                  </button>
                  <button type="button" className="booking__all" onClick={() => (setAsking(false), setError(""))} disabled={busy}>
                    Keep my membership
                  </button>
                </p>
              </>
            ) : m.termDone ? (
              <>
                <p>Your minimum term is done. You can cancel any time, and it ends at the end of that week.</p>
                <p className="macc__actions">
                  <button type="button" className="booking__all macc__stop" onClick={() => setAsking(true)}>
                    Cancel membership
                  </button>
                </p>
              </>
            ) : (
              <>
                <p>
                  You can cancel after your last minimum-term payment, on <strong>{m.cancelFrom}</strong>.
                </p>
                <p className="macc__soft">
                  {m.paymentsLeft} weekly payment{m.paymentsLeft === 1 ? "" : "s"} to go. Serious illness, injury or a permanent move? <a href={PHONE.href}>Talk to us</a>.
                </p>
              </>
            )
          ) : (
            <p>
              You asked to cancel on {m.cancelRequested}. {m.cancelAt ? `It ends ${m.cancelAt}, at the end of your minimum term.` : m.weekEnds ? `It ends ${m.weekEnds}.` : "It ends at the end of your current week."} Changed your
              mind? <a href={PHONE.href}>Call us</a>.
            </p>
          )}
        </div>
      </div>
      <p className="macc__soft">
        To upgrade, <a href={EMAIL.href}>email us</a> or call {PHONE.label}. See the <a href="/membership-terms">Membership Terms and Conditions</a>.
      </p>
    </section>
  );
}
