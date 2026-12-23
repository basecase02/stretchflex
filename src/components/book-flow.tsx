"use client";

import { useEffect, useRef, useState } from "react";
import { PHONE, type Session } from "@/content/site";
import { trackPurchase } from "@/lib/track";

export type SiteBooked = { appointment: string; typeId: number; name: string; manage?: string };

/** The time being paid for, kept for this tab: choosing again gives it back first. */
const HOLD_KEY = "stretchflex-hold";
const PERTH = "Australia/Perth";

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: PERTH });
const monthAfter = (month: string, n: number) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};
/** Acuity writes times as 2026-12-15T09:00:00+0800. */
const stamp = (time: string) => new Date(time.replace(/([+-]\d{2})(\d{2})$/, "$1:$2"));
const noon = (date: string) => new Date(`${date}T12:00:00+08:00`);
const part = (date: string, options: Intl.DateTimeFormatOptions) => noon(date).toLocaleDateString("en-AU", { timeZone: PERTH, ...options });
const clock = (time: string) => stamp(time).toLocaleTimeString("en-AU", { timeZone: PERTH, hour: "numeric", minute: "2-digit" });
const EMAIL = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

/** "Thursday 17 December, 9:00 am" */
export const whenText = (time: string) => `${part(time.slice(0, 10), { weekday: "long", day: "numeric", month: "long" })}, ${clock(time)}`;

/** How many months of days to load so that `day` is among them. */
const monthsTo = (day?: string) => {
  if (!day) return 2;
  const [y, m] = day.split("-").map(Number);
  const [ty, tm] = today().split("-").map(Number);
  return Math.min(6, Math.max(2, (y - ty) * 12 + (m - tm) + 1));
};

/** Each session's photo, the one Acuity shows with it (Appointment Types → the type → image), by Acuity type. */
const ACUITY_IMAGES = "https://cdn-s.acuityscheduling.com/appointmentType-";
const PHOTOS: Record<number, string> = {
  100593536: "100593536.jpg",
  100598223: "thumb-100598223.jpg",
  100598234: "thumb-100598234.jpg",
  100598276: "thumb-100598276.jpg",
  100598282: "thumb-100598282.jpg",
  100598286: "thumb-100598286.jpg",
  100598302: "thumb-100598302.jpg",
  100598308: "100598308.jpg",
  101324648: "101324648.jpg",
};

/** The photo's address, or "" for a session without one. */
export const sessionPhoto = (acuityId?: number) => (acuityId && PHOTOS[acuityId] ? `${ACUITY_IMAGES}${PHOTOS[acuityId]}` : "");

type Back = { state: "checking" | "unpaid" | "stuck" | "expired"; pay?: string };

/**
 * Booking on the site, steps 1 to 3: a time (read from Acuity's calendar),
 * your details, then Square's checkout, which takes cards, Apple Pay, Google
 * Pay and Afterpay. Back from Square, the booking is confirmed and step 4
 * (SessionQuestions) takes over. The work is done by api/gift/booking.ts.
 *
 * With `onTime`, only step 1 runs here: the chosen time is handed back and
 * Acuity's scheduler takes the details and the payment (the studio's choice,
 * 14 December 2026: this time picker, Acuity's payment).
 *
 * No <form>, so the ad pixels on the page don't read what is typed here.
 */
export function BookFlow({
  session, therapist, onStep, onBooked, onTime, onFail, startDay,
}: {
  session: Session;
  /** On stretch sessions, the therapist from the gender question ("biljana" or "ray"): only their free times are shown. */
  therapist?: string;
  /** 1 time, 2 details, 3 paying. */
  onStep: (step: number) => void;
  onBooked: (booked: SiteBooked) => void;
  /** A time was chosen and the rest happens elsewhere (Acuity's scheduler). */
  onTime?: (time: string) => void;
  /** The times couldn't be read; without it, a message is shown. */
  onFail?: () => void;
  /** The day to open on, e.g. when coming back to change the time. */
  startDay?: string;
}) {
  const who = therapist ? `&c=${encodeURIComponent(therapist)}` : "";
  /** The days with a free time, by month ("2027-01"); a month not in it yet is loading. */
  const [byMonth, setByMonth] = useState<Record<string, string[]>>({});
  /** The month on show in the calendar. */
  const [view, setView] = useState("");
  const [day, setDay] = useState(startDay ?? "");
  const [times, setTimes] = useState<string[] | null>(null);
  const [time, setTime] = useState("");
  const [details, setDetails] = useState(false);
  const [form, setForm] = useState({ firstName: "", lastName: "", phone: "", email: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [back, setBack] = useState<Back | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const timesRef = useRef<HTMLDivElement>(null);
  const handlers = useRef({ onStep, onBooked, onFail });
  handlers.current = { onStep, onBooked, onFail };
  const failed = () => {
    if (handlers.current.onFail) handlers.current.onFail();
    else setError(`We couldn't load the times. Please try again, or call us on ${PHONE.label}.`);
  };

  const toTop = () =>
    requestAnimationFrame(() => {
      const el = top.current;
      if (!el) return;
      const clear = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 96;
      const y = el.getBoundingClientRect().top + window.scrollY - clear - 60;
      if (window.scrollY > y) window.scrollTo({ top: Math.max(0, y) });
    });

  useEffect(() => {
    handlers.current.onStep(back ? 3 : details ? 2 : 1);
  }, [back, details]);

  // Back from Square: is it paid, and is the booking made?
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const b = query.get("b");
    const t = query.get("t");
    if (!b || !t) return;
    setBack({ state: "checking" });
    let tries = 0;
    let stopped = false;
    const settle = () => {
      window.history.replaceState(null, "", `${window.location.pathname}?session=${session.id}`);
      try {
        sessionStorage.removeItem(HOLD_KEY);
      } catch {}
    };
    const load = async () => {
      if (stopped) return;
      let data: Record<string, any> = {};
      try {
        const res = await fetch(`/api/gift/book-status?b=${encodeURIComponent(b)}&t=${encodeURIComponent(t)}`);
        data = await res.json().catch(() => ({}));
        if (!res.ok) data = { state: res.status === 422 ? "expired" : "waiting" };
      } catch {
        data = { state: "waiting" };
      }
      if (stopped) return;
      if (data.state === "booked") {
        settle();
        trackPurchase({ id: session.id, name: session.name, value: session.price }, `appointment-${data.appointment}`, true);
        handlers.current.onBooked({ appointment: String(data.appointment), typeId: Number(data.typeId), name: String(data.name ?? session.name), manage: data.manage || undefined });
        return;
      }
      if (data.state === "stuck" || data.state === "expired") {
        settle();
        setBack({ state: data.state });
        return;
      }
      // Paid and being booked takes a few seconds; not paid yet may mean they came back without paying.
      if (++tries < (data.paid ? 40 : 6)) return void setTimeout(load, 2500);
      setBack({ state: data.paid ? "stuck" : "unpaid", pay: data.pay });
    };
    load();
    return () => {
      stopped = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadMonth = (month: string) =>
    fetch(`/api/gift/book-days?s=${session.id}&m=${month}${who}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("days"))))
      .then((data: { days?: string[] }) => (data.days ?? []).filter((d) => d.startsWith(month) && d >= today()).sort());

  // First, the months up to the one to open on (at least three): the calendar opens on the
  // chosen day's month, or on the first month with a free time.
  useEffect(() => {
    let stopped = false;
    const first = today().slice(0, 7);
    const list = Array.from({ length: Math.max(3, monthsTo(startDay)) }, (_, i) => monthAfter(first, i));
    Promise.all(list.map(loadMonth))
      .then((all) => {
        if (stopped) return;
        setByMonth(Object.fromEntries(list.map((m, i) => [m, all[i]])));
        const open = all.flat();
        const start = startDay && open.includes(startDay) ? startDay : open[0] ?? "";
        setDay(start);
        setView(start ? start.slice(0, 7) : first);
      })
      .catch(() => !stopped && failed());
    return () => {
      stopped = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.id, who]);

  // A later month, when it's shown: loaded then, and its first free day chosen.
  useEffect(() => {
    if (!view || byMonth[view]) return;
    let stopped = false;
    loadMonth(view)
      .then((list) => {
        if (stopped) return;
        setByMonth((now) => ({ ...now, [view]: list }));
        setDay((now) => (now.startsWith(view) ? now : list[0] ?? ""));
      })
      .catch(() => !stopped && setByMonth((now) => ({ ...now, [view]: [] })));
    return () => {
      stopped = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  /** Shows another month; its first free day is chosen, so its times show straight away. */
  const showMonth = (month: string) => {
    setView(month);
    setError("");
    const list = byMonth[month];
    if (list) setDay(list.includes(day) ? day : list[0] ?? "");
  };

  /** A day tapped: its times, brought into view on a phone, where they sit under the calendar. */
  const pickDay = (d: string) => {
    setDay(d);
    setError("");
    requestAnimationFrame(() => {
      const el = timesRef.current;
      if (!el || window.matchMedia("(min-width: 720px)").matches) return;
      const box = el.getBoundingClientRect();
      if (box.top > window.innerHeight - 140) {
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollBy({ top: box.top - window.innerHeight / 3, behavior: reduce ? "auto" : "smooth" });
      }
    });
  };

  const loadTimes = (date: string) => {
    setTimes(null);
    return fetch(`/api/gift/book-times?s=${session.id}&d=${date}${who}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("times"))))
      .then((data: { times: string[] }) => data.times ?? []);
  };

  useEffect(() => {
    if (!day) return setTimes(null);
    let stopped = false;
    loadTimes(day)
      .then((list) => !stopped && setTimes(list))
      .catch(() => !stopped && (setTimes([]), failed()));
    return () => {
      stopped = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, session.id, who]);

  const choose = (t: string) => {
    if (onTime) return onTime(t);
    setTime(t);
    setError("");
    setDetails(true);
    toTop();
  };

  const change = () => {
    setDetails(false);
    setError("");
    toTop();
  };

  const again = () => {
    window.history.replaceState(null, "", `${window.location.pathname}?session=${session.id}`);
    setBack(null);
    setDetails(false);
    setTime("");
    if (day) loadTimes(day).then(setTimes).catch(() => setTimes([]));
  };

  const pay = async () => {
    const firstName = form.firstName.trim();
    const lastName = form.lastName.trim();
    const email = form.email.trim();
    if (!firstName || !lastName) return setError("Add your first and last name.");
    if (!EMAIL.test(email)) return setError("Check your email address.");
    setBusy(true);
    setError("");
    try {
      let replaces: unknown;
      try {
        replaces = JSON.parse(sessionStorage.getItem(HOLD_KEY) ?? "null") ?? undefined;
      } catch {}
      const res = await fetch("/api/gift/book-start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ session: session.id, therapist, time, firstName, lastName, email, phone: form.phone.trim(), replaces }),
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; b?: string; t?: string; error?: string };
      if (res.status === 409) {
        // Someone took it while they typed: back to the times, minus that one.
        setBusy(false);
        setDetails(false);
        setTime("");
        setError(data.error || "That time has just been taken. Please choose another.");
        loadTimes(day).then(setTimes).catch(() => setTimes([]));
        toTop();
        return;
      }
      if (!res.ok || !data.url) throw new Error(data.error || `We couldn't start the payment. Please try again, or call us on ${PHONE.label}.`);
      try {
        sessionStorage.setItem(HOLD_KEY, JSON.stringify({ b: data.b, t: data.t }));
      } catch {}
      window.location.href = data.url;
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const field = (key: keyof typeof form, label: string, type: string, autoComplete: string, optional = false) => (
    <label className="bf__field">
      <span>
        {label} {optional && <small>Optional</small>}
      </span>
      <input
        type={type}
        name={`bf-${key}`}
        autoComplete={autoComplete}
        inputMode={type === "tel" ? "tel" : type === "email" ? "email" : undefined}
        maxLength={key === "email" ? 120 : 60}
        value={form[key]}
        onChange={(e) => (setForm({ ...form, [key]: e.target.value }), setError(""))}
        onKeyDown={(e) => e.key === "Enter" && !busy && pay()}
      />
    </label>
  );

  if (back) {
    return (
      <div className="bf bf--back" ref={top} aria-live="polite">
        {back.state === "checking" && (
          <>
            <div className="bf__spin" aria-hidden="true" />
            <h2 className="pick__title">Confirming your booking</h2>
            <p className="bf__lead">This takes a few seconds. Please keep this page open.</p>
          </>
        )}
        {back.state === "unpaid" && (
          <>
            <h2 className="pick__title">Your payment didn&rsquo;t go through</h2>
            <p className="bf__lead">Nothing was charged, and we&rsquo;re still keeping your time for a few minutes.</p>
            <div className="bf__row">
              {back.pay && (
                <a className="btn btn--lg" href={back.pay}>
                  Finish paying
                </a>
              )}
              <button type="button" className="booking__all" onClick={again}>
                Choose another time
              </button>
            </div>
          </>
        )}
        {back.state === "expired" && (
          <>
            <h2 className="pick__title">That time was released</h2>
            <p className="bf__lead">It wasn&rsquo;t paid for within 30 minutes, so nothing was charged. Please choose a time again.</p>
            <div className="bf__row">
              <button type="button" className="btn btn--lg" onClick={again}>
                Choose a time
              </button>
            </div>
          </>
        )}
        {back.state === "stuck" && (
          <>
            <h2 className="pick__title">Paid. We&rsquo;ll confirm your time shortly</h2>
            <p className="bf__lead">
              Your payment went through, but we couldn&rsquo;t lock in the time automatically. The studio has been told and will confirm it with you. You can also
              call us on <a href={PHONE.href}>{PHONE.label}</a>.
            </p>
          </>
        )}
      </div>
    );
  }

  if (details && time) {
    return (
      <div className="bf" ref={top}>
        <p className="bf__chosen">
          <span>
            <span className="booking__label">Your time</span>
            <strong>
              {part(time.slice(0, 10), { weekday: "long", day: "numeric", month: "long" })}, {clock(time)}
            </strong>
          </span>
          <button type="button" className="booking__all" onClick={change}>
            Change
          </button>
        </p>
        <h2 className="pick__title">Your details</h2>
        <div className="bf__fields">
          {field("firstName", "First name", "text", "given-name")}
          {field("lastName", "Last name", "text", "family-name")}
          {field("phone", "Phone", "tel", "tel", true)}
          {field("email", "Email", "email", "email")}
        </div>
        {error && (
          <p className="sq__alert" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="btn btn--lg bf__pay" onClick={pay} disabled={busy} aria-busy={busy}>
          {busy ? "Keeping your time…" : `Continue to payment · $${session.price}`}
        </button>
        <p className="bf__small">
          Pay by card, Apple Pay, Google Pay or Afterpay on Square&rsquo;s secure checkout. We keep your time for 30 minutes while you pay.
        </p>
      </div>
    );
  }

  const first = today().slice(0, 7);
  /** Six months ahead at most, as far as the studio takes bookings online. */
  const last = monthAfter(first, 5);
  const inView = view ? byMonth[view] : undefined;
  const loaded = Object.keys(byMonth).length > 0;
  /** Nothing free in any month loaded so far (at least three). */
  const none = loaded && Object.values(byMonth).every((list) => list.length === 0);
  const groups = times ? dayParts(times) : [];

  return (
    <div className="bf" ref={top}>
      <h2 className="pick__title">Choose a day and time</h2>
      {error && (
        <p className="sq__alert" role="alert">
          {error}
        </p>
      )}
      {!loaded ? (
        <div className="bf__wait" aria-hidden="true" />
      ) : (
        <div className="cal">
          <div className="cal__month">
            <div className="cal__head">
              <button type="button" className="cal__nav" aria-label="Previous month" disabled={view <= first} onClick={() => showMonth(monthAfter(view, -1))}>
                <Arrow back />
              </button>
              <h3 className="cal__name" aria-live="polite">
                {monthName(view)}
              </h3>
              <button type="button" className="cal__nav" aria-label="Next month" disabled={view >= last} onClick={() => showMonth(monthAfter(view, 1))}>
                <Arrow />
              </button>
            </div>
            <div className="cal__week" aria-hidden="true">
              {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
                <span key={i}>{d}</span>
              ))}
            </div>
            <div className="cal__days" role="group" aria-label={`Days in ${monthName(view)}`} aria-busy={!inView}>
              {monthCells(view).map((d, i) => {
                if (!d) return <span key={`b${i}`} />;
                const open = Boolean(inView?.includes(d));
                const on = d === day;
                return (
                  <button
                    key={d}
                    type="button"
                    className={`cal__day${open ? " is-open" : ""}${on ? " is-on" : ""}${d === today() ? " is-today" : ""}`}
                    disabled={!open}
                    aria-pressed={open ? on : undefined}
                    aria-label={`${part(d, { weekday: "long", day: "numeric", month: "long" })}${open ? "" : ", no times"}`}
                    onClick={() => pickDay(d)}
                  >
                    {Number(d.slice(8))}
                  </button>
                );
              })}
            </div>
            <p className="cal__key">
              <span className="cal__dot" aria-hidden="true" /> Days with free times
            </p>
          </div>

          <div className="cal__times" ref={timesRef} aria-live="polite">
            {!inView ? (
              <div className="bf__wait" aria-hidden="true" />
            ) : !day ? (
              <p className="bf__lead">
                {none || view >= last ? (
                  <>
                    No times are open online right now. Call us on <a href={PHONE.href}>{PHONE.label}</a> and we&rsquo;ll fit you in.
                  </>
                ) : (
                  `No free times in ${monthName(view).split(" ")[0]}. Try the next month.`
                )}
              </p>
            ) : (
              <>
                <p className="cal__date">
                  {part(day, { weekday: "long", day: "numeric", month: "long" })}
                  <span>Perth time</span>
                </p>
                {times === null ? (
                  <div className="bf__wait" aria-hidden="true" />
                ) : times.length === 0 ? (
                  <p className="bf__lead">No times left on this day. Please choose another.</p>
                ) : (
                  groups.map(([name, list]) => (
                    <div key={name} className="cal__part" role="group" aria-label={`${name} times`}>
                      <p className="cal__part-name">{name}</p>
                      <div className="bf__times">
                        {list.map((t) => (
                          <button key={t} type="button" className="bf__time" onClick={() => choose(t)}>
                            {clock(t)}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** "2027-01" → "January 2027" */
const monthName = (month: string) => (month ? part(`${month}-15`, { month: "long", year: "numeric" }) : "");

/** The month's days as "2027-01-04", with "" before the 1st so it falls on its weekday (weeks start on Monday). */
function monthCells(month: string): string[] {
  if (!month) return [];
  const [y, m] = month.split("-").map(Number);
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return [...Array<string>(lead).fill(""), ...Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
}

/** A day's times as morning, afternoon and evening (Acuity writes them in Perth time: the hour is in the text). */
function dayParts(times: string[]): [string, string[]][] {
  const parts: [string, string[]][] = [
    ["Morning", times.filter((t) => Number(t.slice(11, 13)) < 12)],
    ["Afternoon", times.filter((t) => Number(t.slice(11, 13)) >= 12 && Number(t.slice(11, 13)) < 17)],
    ["Evening", times.filter((t) => Number(t.slice(11, 13)) >= 17)],
  ];
  return parts.filter(([, list]) => list.length);
}

function Arrow({ back = false }: { back?: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={back ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
    </svg>
  );
}
