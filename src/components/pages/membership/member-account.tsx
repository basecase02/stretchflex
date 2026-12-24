"use client";

import "@/styles/booking.css";
import "@/styles/membership-join.css";
import "@/styles/member-account.css";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { EMAIL, PHONE, TRACK_LABEL, TRACK_URL } from "@/content/site";

/** As api/gift/membership.ts (memberView) sends it. */
type Membership = {
  id: string;
  plan: string;
  name: string;
  collection: string;
  price: string;
  status: "active" | "cancel-requested" | "stopped" | "cancelled";
  code: string;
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
  sessions: { id: string; name: string; each: number; left: number | null; href: string }[];
};
type Booking = { id: number; when: string; session: string; with: string; withCode: boolean; past: boolean; manage: string };
type Me = { email: string; firstName: string; acuityDown: boolean; memberships: Membership[]; bookings: Booking[] };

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
 */
export function MemberAccount() {
  const [me, setMe] = useState<Me | null>(null);
  const [phase, setPhase] = useState<"loading" | "email" | "code" | "in">("loading");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const codeInput = useRef<HTMLInputElement>(null);
  const emailInput = useRef<HTMLInputElement>(null);

  const load = async () => {
    try {
      const { status, data } = await call("/me");
      if (status === 200) {
        setMe(data as unknown as Me);
        setPhase("in");
        return;
      }
      if (status === 429) setError(errorOf(data, "Too many requests. Please try again soon."));
    } catch {
      setError("We couldn’t reach StretchFLEX just now. Check your connection and try again.");
    }
    setPhase("email");
  };

  useEffect(() => {
    load();
  }, []);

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
    setBusy(true);
    await call("/signout", {}).catch(() => {});
    setBusy(false);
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
            <h1 className="booking__title">{phase !== "in" ? "Members" : me?.memberships.length ? "Your membership" : "Your bookings"}</h1>
          </div>
          <p className="booking__note">Your bookings, and your membership if you have one, any time.</p>
        </header>

        <div className="booking__frame">
          {phase === "loading" ? (
            <div className="booking__loading" aria-hidden="true" />
          ) : phase === "in" && me ? (
            <Account me={me} onChange={setMe} onSignOut={signOut} busy={busy} />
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
                  <p className="mdoor__no" aria-hidden="true">
                    01
                  </p>
                  <h2 className="macc__title">Member log in</h2>
                  <p className="macc__lead">Use the email you booked or joined with. We’ll email you a 6-digit code. No password needed.</p>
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
                      maxLength={6}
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
                    <span className="mdoor__no" aria-hidden="true">
                      02
                    </span>
                    <span>
                      <strong>New here?</strong>
                      <a href="/membership">See memberships and join</a>
                    </span>
                  </li>
                  <li>
                    <span className="mdoor__no" aria-hidden="true">
                      03
                    </span>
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

/** Signed in: each membership, then the bookings. */
function Account({ me, onChange, onSignOut, busy }: { me: Me; onChange: (me: Me) => void; onSignOut: () => void; busy: boolean }) {
  const upcoming = me.bookings.filter((b) => !b.past);
  const past = me.bookings.filter((b) => b.past);
  return (
    <div className="macc">
      <div className="macc__who">
        <p>
          <strong>{me.firstName ? `Hi ${me.firstName}` : "Signed in"}</strong>
          <span>{me.email}</span>
        </p>
        <button type="button" className="macc__link" onClick={onSignOut} disabled={busy}>
          Sign out
        </button>
      </div>

      {me.acuityDown ? (
        <p className="macc__warn" role="status">
          We couldn’t reach our booking system just now, so sessions left and bookings may be missing. Please try again soon.
        </p>
      ) : null}

      {me.memberships.map((m) => (
        <Plan key={m.id} m={m} onChange={onChange} />
      ))}

      <div className="macc__part">
        <h2 className="mjoin__h">{upcoming.length ? "Your bookings" : "Your bookings, last 60 days"}</h2>
        {me.bookings.length ? (
          <ul className="macc__bookings">
            {[...upcoming, ...past].map((b) => (
              <li key={b.id} className={b.past ? "is-past" : undefined}>
                <span className="macc__when">{b.when}</span>
                <span className="macc__what">
                  {b.session}
                  {b.with ? <small> with {b.with}</small> : null}
                  {b.manage ? (
                    <a className="macc__manage" href={b.manage} target="_blank" rel="noopener">
                      Reschedule or cancel
                    </a>
                  ) : null}
                </span>
                <span className="macc__tag">{b.past ? "Past" : b.withCode ? "Membership" : "Booked"}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="macc__muted">No bookings in the last 60 days.</p>
        )}
        <p className="macc__actions macc__again">
          <a className="btn btn--caps btn--red" href="/book-your-session">
            {me.bookings.length ? "Book another session" : "Book a session"}
          </a>
          <span className="macc__muted">
            Changes inside our cancellation window? Call <a href={PHONE.href}>{PHONE.label}</a>.
          </span>
        </p>
      </div>

      {me.memberships.length ? null : (
        <p className="macc__member">
          <strong>Two sessions every week, from $89.</strong> Members save up to $120 a week. <a href="/membership">See memberships</a>
        </p>
      )}
    </div>
  );
}

/** One membership: the card, the code, this week's sessions, the term, and cancelling. */
function Plan({ m, onChange }: { m: Membership; onChange: (me: Me) => void }) {
  const [copied, setCopied] = useState(false);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // The hold's own form: closed, open (choosing), or taking a booked hold back.
  const [holding, setHolding] = useState<"" | "choose" | "undo">("");
  const [holdDay, setHoldDay] = useState("");
  const [holdLength, setHoldLength] = useState(7);
  const [holdError, setHoldError] = useState("");
  const live = m.status === "active" || m.status === "cancel-requested";
  const onHold = m.status === "active" && m.hold?.state === "on";
  const start = m.holdStarts.find((x) => x.day === holdDay) ?? m.holdStarts[0];
  const end = start?.ends.find((x) => x.days === holdLength) ?? start?.ends[0];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(m.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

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

  return (
    <article className="macc__plan">
      <div className="macc__head">
        <p className="macc__art">
          <Image src={`/images/membership/${m.plan}-card-front.webp`} alt={`${m.name} member card`} width={1040} height={656} sizes="(min-width: 720px) 200px, 40vw" />
        </p>
        <div>
          <p className="booking__label">{m.collection}</p>
          <h2 className="mjoin__name">{m.name}</h2>
          <p className="macc__price">
            <span className={`macc__status is-${m.status}`}>{onHold ? "On hold" : STATUS[m.status]}</span>
            {m.price ? <span>{m.price}/week</span> : null}
          </p>
        </div>
      </div>

      {live ? (
        <div className="macc__code">
          <span className="mjoin__h">Membership code</span>
          <span className="macc__code-row">
            <code>{m.code}</code>
            <button type="button" className="macc__copy" onClick={copy} aria-live="polite">
              {copied ? "Copied" : "Copy"}
            </button>
          </span>
          <span className="macc__muted">Enter it at the payment step when you book. It’s yours only: please don’t share it with anyone.</span>
        </div>
      ) : null}

      {live ? (
        <div className="macc__part">
          <h3 className="mjoin__h">This week</h3>
          <ul className="macc__sessions">
            {m.sessions.map((s) => {
              const left = s.left ?? null;
              return (
                <li key={s.id}>
                  <span className="macc__what">
                    {s.name}
                    <small>{left === null ? `${s.each} a week` : left === 0 ? "None left this week" : `${left} of ${s.each} left`}</small>
                  </span>
                  {left !== null ? (
                    <span className="macc__meter" aria-hidden="true">
                      {Array.from({ length: s.each }, (_, i) => (
                        <i key={i} className={i < left ? "is-left" : undefined} />
                      ))}
                    </span>
                  ) : null}
                  {left !== 0 ? (
                    <a className="btn btn--caps btn--red macc__book" href={s.href}>
                      Book<span className="sr-only"> {s.name}</span>
                    </a>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {m.weekEnds ? (
            <p className="macc__muted">
              {m.status === "cancel-requested" ? `Your last week ends ${m.weekEnds}.` : `Your week resets ${m.weekEnds}, when the next payment is taken. Sessions don’t carry over.`}
            </p>
          ) : null}
        </div>
      ) : null}

      <dl className="macc__facts">
        <div>
          <dt>Joined</dt>
          <dd>{m.joined}</dd>
        </div>
        <div>
          <dt>Weekly payments</dt>
          <dd>{m.termDone ? `${m.weeksPaid} made` : `${m.weeksPaid} of ${m.weeks} for the minimum term`}</dd>
        </div>
        <div>
          <dt>Minimum term</dt>
          <dd>{m.termDone ? `${m.term}, complete` : `${m.term}, ends ${m.minimumEnd}`}</dd>
        </div>
      </dl>

      {/* Payments, the hold and cancelling: always in view, never behind a tap. */}
      <div className="macc__about">
        <h3 className="mjoin__h">{live ? "Payments, pause and cancel" : "About this membership"}</h3>
        <dl className="macc__rows">
          {live ? (
            <div>
              <dt>Payments</dt>
              <dd>
                {m.status === "cancel-requested" ? (
                  m.cancelAt && m.paymentsLeft ? (
                    <>
                      {m.paymentsLeft} weekly payment{m.paymentsLeft === 1 ? "" : "s"} of {m.price} left in your minimum term, the last on {m.cancelFrom}. None after that.
                    </>
                  ) : (
                    <>No more payments are taken{m.cancelAt ? "" : m.weekEnds ? ` after your last week ends, ${m.weekEnds}` : ""}.</>
                  )
                ) : onHold ? (
                  <>
                    No payments while you’re on hold. {m.price ? `${m.price} a week starts again on ` : "They start again on "}
                    {m.hold?.resume}.
                  </>
                ) : (
                  <>
                    {m.price ? `${m.price} is charged to your card automatically every week.` : "Your card is charged automatically every week."}
                    {m.nextPayment || m.weekEnds ? ` Next payment: ${m.nextPayment || m.weekEnds}.` : ""}
                  </>
                )}
              </dd>
            </div>
          ) : null}

          {m.status === "active" ? (
            <div>
              <dt>Pause</dt>
              <dd>
                {m.hold ? (
                  m.hold.state === "done" ? (
                    <>
                      Your one hold has been used ({m.hold.from} to {m.hold.to}).
                    </>
                  ) : holding === "undo" ? (
                    <div className="macc__confirm">
                      <p>
                        <strong>Cancel your hold?</strong> Your membership and weekly payments carry on as usual, and your hold stays yours to use another time.
                      </p>
                      {holdError ? (
                        <p className="sq__alert" role="alert">
                          {holdError}
                        </p>
                      ) : null}
                      <p className="macc__actions">
                        <button type="button" className="btn btn--caps" onClick={() => hold("/hold-cancel")} disabled={busy}>
                          {busy ? "Sending…" : "Yes, cancel my hold"}
                        </button>
                        <button type="button" className="macc__link" onClick={() => (setHolding(""), setHoldError(""))} disabled={busy}>
                          Keep my hold
                        </button>
                      </p>
                    </div>
                  ) : (
                    <>
                      {m.hold.state === "on" ? "On hold until " : "Your hold is booked: "}
                      <strong>{m.hold.state === "on" ? m.hold.to : `${m.hold.from} to ${m.hold.to}`}</strong>. No payments are taken in that time. Your membership and payments start again on{" "}
                      {m.hold.resume}.
                      {m.hold.canCancel ? (
                        <span className="macc__actions">
                          <button type="button" className="macc__danger" onClick={() => setHolding("undo")}>
                            Cancel this hold
                          </button>
                        </span>
                      ) : null}
                    </>
                  )
                ) : start && end ? (
                  holding === "choose" ? (
                    <div className="macc__confirm macc__hold">
                      <p className="macc__fields">
                        <label>
                          <span>Start on</span>
                          <select value={start.day} onChange={(e) => setHoldDay(e.target.value)} disabled={busy}>
                            {m.holdStarts.map((x) => (
                              <option key={x.day} value={x.day}>
                                {x.label}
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
                        <button type="button" className="btn btn--caps" onClick={() => hold("/hold")} disabled={busy}>
                          {busy ? "Sending…" : "Book my hold"}
                        </button>
                        <button type="button" className="macc__link" onClick={() => (setHolding(""), setHoldError(""))} disabled={busy}>
                          Not now
                        </button>
                      </p>
                    </div>
                  ) : (
                    <>
                      One hold of up to 30 days, with 7 days’ notice. No payments while you’re on hold, and that time doesn’t count towards your minimum term.
                      <span className="macc__actions">
                        <button type="button" className="macc__danger" onClick={() => setHolding("choose")}>
                          Pause my membership
                        </button>
                      </span>
                    </>
                  )
                ) : (
                  <>
                    One hold of up to 30 days. Ask in writing at least 7 days before: <a href={EMAIL.href}>email us</a> or call {PHONE.label}.
                  </>
                )}
              </dd>
            </div>
          ) : null}

          <div>
            <dt>{live ? "Cancel" : "Status"}</dt>
            <dd>
              {m.status === "active" ? (
                asking ? (
                  <div className="macc__confirm">
                    {m.termDone ? (
                      <p>
                        <strong>Cancel {m.name}?</strong>{" "}
                        {onHold ? (
                          <>You’re on hold, so it ends today, and you won’t be charged again.</>
                        ) : (
                          <>
                            It ends at the end of this week{m.weekEnds ? `, ${m.weekEnds}` : ""}, and you won’t be charged after that. You can still use any sessions left this week.
                          </>
                        )}
                      </p>
                    ) : (
                      <p>
                        <strong>Cancel {m.name}?</strong> It ends on {m.minimumEnd}, at the end of your minimum term. {m.paymentsLeft} weekly payment{m.paymentsLeft === 1 ? "" : "s"} remain
                        {m.paymentsLeft === 1 ? "s" : ""}, the last on {m.cancelFrom}, and you won’t be charged after that.
                      </p>
                    )}
                    {error ? (
                      <p className="sq__alert" role="alert">
                        {error}
                      </p>
                    ) : null}
                    <p className="macc__actions">
                      <button type="button" className="btn btn--caps btn--red" onClick={cancel} disabled={busy}>
                        {busy ? "Sending…" : "Yes, cancel"}
                      </button>
                      <button type="button" className="macc__link" onClick={() => (setAsking(false), setError(""))} disabled={busy}>
                        Keep my membership
                      </button>
                    </p>
                  </div>
                ) : m.termDone ? (
                  <>
                    Your minimum term is complete, so you can cancel any time. It ends at the end of the week you cancel in.
                    <span className="macc__actions">
                      <button type="button" className="macc__danger" onClick={() => setAsking(true)}>
                        Cancel membership
                      </button>
                    </span>
                  </>
                ) : (
                  <>
                    You can cancel here any time. Your minimum term ends <strong>{m.minimumEnd}</strong>, so your membership ends then. Serious illness, injury or a permanent move?{" "}
                    <a href={PHONE.href}>Talk to us</a>.
                    <span className="macc__actions">
                      <button type="button" className="macc__danger" onClick={() => setAsking(true)}>
                        Cancel membership
                      </button>
                    </span>
                  </>
                )
              ) : null}

              {m.status === "cancel-requested" ? (
                <>
                  You asked to cancel on {m.cancelRequested}. {m.cancelAt ? `It ends ${m.cancelAt}, at the end of your minimum term.` : m.weekEnds ? `It ends ${m.weekEnds}.` : "It ends at the end of your current week."}{" "}
                  Changed your mind? <a href={PHONE.href}>Call us</a>.
                </>
              ) : null}

              {m.status === "stopped" ? (
                <>
                  This membership has stopped in our booking system, usually because a weekly payment didn’t go through. <a href={PHONE.href}>Call us</a> and we’ll sort it out.
                </>
              ) : null}

              {m.status === "cancelled" ? (
                <>
                  This membership has ended. Thanks for being a member. Want to come back? <a href={`/membership#${m.plan}`}>See {m.name}</a>.
                </>
              ) : null}
            </dd>
          </div>
        </dl>
        {live ? (
          <p className="macc__muted">
            To upgrade, <a href={EMAIL.href}>email us</a> or call {PHONE.label}. See the <a href="/membership-terms">Membership Terms and Conditions</a>.
          </p>
        ) : null}
      </div>
    </article>
  );
}
