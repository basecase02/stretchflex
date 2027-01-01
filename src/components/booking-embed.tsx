"use client";

import "@/styles/booking.css";
import { useEffect, useRef, useState } from "react";
import { BookFlow, whenText, type SiteBooked } from "@/components/book-flow";
import { BookingDone, type Done } from "@/components/booking-done";
import { DetailsFirst } from "@/components/details-first";
import { SessionPicker } from "@/components/session-picker";
import { TherapistStep } from "@/components/therapist-step";
import { ACUITY_URL, BOOKABLE, INTRO_SESSION, PHONE, TRACK_LABEL, TRACK_URL } from "@/content/site";
import { finishVisit, keptDetails, saveVisit, VISIT_STEP, type Details } from "@/lib/booking-visit";
import { GENDERS, STRETCH_TYPES } from "@/lib/session-questions";
import { therapistFor } from "@/lib/therapist";
import { isFrom, readBooked, trackCheckout, trackPurchase } from "@/lib/track";

/**
 * The Acuity scheduler, inside the site. Its look (fonts, colours, buttons)
 * is set in Acuity under Scheduling Page → Styles and Advanced CSS, so it
 * matches the pages around it.
 *
 * A session's "Book" button links here with ?session=<id>; the scheduler then
 * opens straight on that session's times, with a way back to every session.
 * Without one, the visitor picks a session first (SessionPicker).
 *
 * The order after that is the client's (14 December 2026): 1 times, 2 name,
 * phone and email, 3 payment, all in Acuity. Once Acuity says the booking is
 * made, the page shows it confirmed, with its booking reference (BookingDone).
 * The health and focus questions are no longer asked here (the studio's
 * request, 23 December 2026): the confirmation email links to them.
 *
 * The steps above the scheduler are a map and a way back: a step already done
 * (the session, the therapist question, the time) can be tapped to change it.
 *
 * Stretch sessions start with one more step (21 December 2026, the studio's
 * strict rule): the gender question, then only that therapist's free times,
 * women Biljana's, everyone else Ray's (src/lib/therapist.ts). Acuity opens on
 * that therapist's calendar, so the booking, and every email Acuity sends about
 * it, names the right therapist from the start. The answer is written onto the
 * booking as soon as Acuity says it's made (/api/gift/booking-gender). The
 * page never names the therapist or shows their photo (the studio's request,
 * 23 December 2026).
 *
 * The frame is part of the page: at every step Acuity says how tall it is
 * and where to scroll, and the frame is sized to fit, so the page scrolls and
 * the frame never does. (Acuity's own embed.js only does this for frames on
 * the page when it loads, and this one appears later.)
 *
 * Step 1, the time, is the site's own picker (BookFlow, reading Acuity's
 * calendar); the scheduler then opens on that time, at "Your information",
 * and takes the details and the payment (the studio's choice, 14 December
 * 2026: payment stays with Acuity). If the times can't be read, or with
 * ?pay=code, Acuity's whole scheduler is shown instead.
 *
 * Steps 1 to 3 can also all run on the site (BookFlow), paying on Square's
 * checkout, which takes Apple Pay, Google Pay and Afterpay; Acuity's checkout
 * only takes cards. That is off (SITE_CHECKOUT) and runs only on ?pay=square.
 */
const SITE_CHECKOUT = false;

/**
 * Name, phone and email asked on the site (DetailsFirst) before Acuity opens
 * with all three filled in, so they are saved for the studio's unfinished
 * bookings page even if the client never pays (src/lib/booking-visit.ts).
 * Off from 21 to 23 December 2026, when the email seemed not to carry over and
 * had to be typed twice; it does (Acuity shows it as a chip under its empty
 * email box), so Acuity's "Your information" only needs "Continue to payment".
 * Keep ASKS_DETAILS in api/gift/unfinished-report.ts the same as this.
 */
const DETAILS_FIRST = true;

/** Acuity's scheduler by its own address, which can open on a chosen time. */
const ACUITY_AT = "https://app.acuityscheduling.com/schedule/3754a413";

/** The booking just made, kept for this tab, so a reload soon after still shows it confirmed (not a later visit to book again). */
const DONE_KEY = "stretchflex-booked";
const DONE_KEEP_MS = 30 * 60_000;
type Kept = Done & { at: number; session: string | null };
/** The gender answer, kept for this tab, so a reload or another session doesn't ask it again. */
const GENDER_KEY = "stretchflex-gender";

/** Writes the gender answer onto a stretch booking, at once (see api/gift/answers.ts, saveGender). */
const sendGender = (appointment: string, typeId: number | undefined, gender: string) => {
  if (!gender || !typeId || !STRETCH_TYPES.includes(typeId)) return;
  fetch("/api/gift/booking-gender", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ appointment, gender }),
    keepalive: true,
  }).catch(() => {});
};

const STEPS = ["Time", "Details", "Pay"];

export function BookingEmbed() {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [booked, setBooked] = useState<Done | null>(null);
  const [onSite, setOnSite] = useState(SITE_CHECKOUT);
  const [siteStep, setSiteStep] = useState(1);
  /** The time chosen in the site's picker, as Acuity writes it; the scheduler opens on it. */
  const [picked, setPicked] = useState<string | null>(null);
  const [detailsFirst, setDetailsFirst] = useState(DETAILS_FIRST);
  const [details, setDetails] = useState<Details>({ firstName: "", lastName: "", phone: "", email: "" });
  /** The details as they were handed to Acuity; null while they are still being asked. */
  const [given, setGiven] = useState<Details | null>(null);
  /** A time that was no longer free when they went on to pay (someone else booked it, or the therapist blocked it). */
  const [gone, setGone] = useState<string | null>(null);
  const [lastDay, setLastDay] = useState("");
  /** Acuity's whole scheduler, its own time picker included. */
  const [plain, setPlain] = useState(false);
  /** 2 details or 3 payment, inside the scheduler. */
  const [frameStep, setFrameStep] = useState(2);
  const [ready, setReady] = useState(false);
  /** The answer to the gender question (stretch sessions), "" until it's given. */
  const [gender, setGender] = useState("");
  const genderRef = useRef("");
  genderRef.current = gender;
  const [height, setHeight] = useState<number | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const firstLoad = useRef(0);
  /** When the scheduler first reported its height, and the height of its first step ("Your information"). */
  const sized = useRef({ first: 0, base: 0 });

  // The query string is read in the browser, so this page stays static.
  useEffect(() => {
    const read = () => {
      const query = new URLSearchParams(window.location.search);
      setSessionId(query.get("session"));
      // Back from Square's checkout (b, t) is always the site's own flow.
      setOnSite(query.get("pay") === "square" || Boolean(query.get("b") && query.get("t")) || (SITE_CHECKOUT && query.get("pay") !== "code"));
      setPlain(query.get("pay") === "code");
      if (DETAILS_FIRST || query.get("details") === "first") {
        setDetailsFirst(true);
        setDetails(keptDetails());
      }
      setGiven(null);
      setPicked(null);
    };
    read();
    try {
      const kept = sessionStorage.getItem(GENDER_KEY) ?? "";
      if (GENDERS.includes(kept as never)) setGender(kept);
    } catch {}
    try {
      const saved = JSON.parse(sessionStorage.getItem(DONE_KEY) ?? "null") as Kept | null;
      const here = new URLSearchParams(window.location.search).get("session");
      if (saved?.appointment && /^\d{1,12}$/.test(saved.appointment) && Date.now() - saved.at < DONE_KEEP_MS && saved.session === here) setBooked(saved);
      else sessionStorage.removeItem(DONE_KEY);
    } catch {}
    setReady(true);
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);

  const session = BOOKABLE.find((s) => s.id === sessionId && s.acuityId);
  const stretch = Boolean(session && STRETCH_TYPES.includes(session.acuityId!));
  const therapist = stretch && gender ? therapistFor(gender) : null;
  /** Stretch sessions: the gender question comes before anything else. */
  const needGender = stretch && !gender && !booked;
  /** Acuity's calendar: the therapist's, or "any" for sessions without one (light, De-Compression). */
  const calendar = therapist ? String(therapist.calendar) : "any";
  // The therapist's calendar; calendarID=any (Acuity's "Any available") for other sessions, so it opens on the times, not on "Select calendar".
  // Acuity fills in the name, phone and email from its address (the email as a chip under its email box, checked 23 December 2026).
  const filled = given
    ? `&${new URLSearchParams(Object.entries({ firstName: given.firstName.trim(), lastName: given.lastName.trim(), phone: given.phone.trim(), email: given.email.trim() }).filter(([, v]) => v))}`
    : "";
  const src =
    session && picked
      ? `${ACUITY_AT}/appointment/${session.acuityId}/calendar/${calendar}/datetime/${encodeURIComponent(picked)}?appointmentTypeIds%5B%5D=${session.acuityId}&calendarIds=${calendar}&ref=embedded_csp${filled}`
      : `${ACUITY_URL}${session ? `&appointmentType=${session.acuityId}&calendarID=${calendar}` : ""}&ref=embedded_csp`;

  // A new scheduler starts at its own height again.
  useEffect(() => {
    setHeight(null);
    setFrameStep(2);
    sized.current = { first: 0, base: 0 };
    firstLoad.current = 0;
  }, [src]);

  const sessionRef = useRef(session);
  sessionRef.current = session;
  /** The time being booked, as the booking is reported done. */
  const pickedRef = useRef<string | null>(null);
  pickedRef.current = picked;

  // For the ads: a session was picked… (once: coming back from Square's checkout is not a second start)
  useEffect(() => {
    if (!session || new URLSearchParams(window.location.search).has("b")) return;
    trackCheckout({ id: session.id, name: session.name, value: session.price });
  }, [session]);

  useEffect(() => {
    /** Scrolls the page to a point in the scheduler, clear of the fixed header. */
    const scrollTo = (offset: number, behavior: ScrollBehavior, onlyIfHidden: boolean) => {
      const el = frame.current;
      if (!el) return;
      const clear = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 96;
      const point = el.getBoundingClientRect().top + window.scrollY + offset;
      if (onlyIfHidden && point > window.scrollY + clear && point < window.scrollY + window.innerHeight) return;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: Math.max(0, point - clear), behavior: reduce ? "auto" : behavior });
    };

    const behaviorOf = (word: string | undefined): ScrollBehavior => (word === "smooth" || word === "instant" ? word : "auto");

    const onMessage = (event: MessageEvent) => {
      if (!isFrom(event.source, frame.current)) return;

      // Acuity's own messages: "sizing:<px>", "scrollTo:<px>[:smooth]", "scrollBy:<px>[:smooth]".
      if (typeof event.data === "string") {
        const [kind, value, behavior] = event.data.split(":");
        const px = parseInt(value, 10);
        if (kind === "sizing" && px > 150) {
          setHeight(px);
          // Acuity doesn't say which step it is on, only how tall it is. Its payment step is a
          // different height from "Your information", so a real change in height is the step
          // changing; going back to the first height is going back.
          const now = Date.now();
          const was = sized.current;
          if (!was.first) was.first = now;
          if (now - was.first < 2500) was.base = px;
          else setFrameStep(Math.abs(px - was.base) > 150 ? 3 : 2);
        } else if (kind === "scrollTo" && !Number.isNaN(px)) scrollTo(px, behaviorOf(behavior), true);
        else if (kind === "scrollBy" && !Number.isNaN(px)) window.scrollBy({ top: px, behavior: behaviorOf(behavior) });
        return;
      }

      // …and a booking was made (our tracking code inside Acuity says so).
      const booked = readBooked(event.data);
      if (!booked) return;
      // Acuity calls the $45 offer "First Visit: The Revive Stretch ($45)".
      const known = /^first visit/i.test(booked.name) ? INTRO_SESSION : BOOKABLE.find((s) => s.name === booked.name);
      const id = known?.id ?? booked.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      trackPurchase({ id, name: booked.name, value: booked.value ?? known?.price ?? 0 }, booked.order, booked.appointment);

      if (/^\d{1,12}$/.test(booked.id)) finishVisit(booked.id);

      // Confirmed, with its booking reference, in place of the scheduler.
      if (!booked.appointment || !/^\d{1,12}$/.test(booked.id)) return;
      const typeId = known?.acuityId ?? sessionRef.current?.acuityId;
      sendGender(booked.id, typeId, genderRef.current);
      showDone({ appointment: booked.id, name: known?.name ?? booked.name, time: pickedRef.current ?? undefined, typeId });
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // Each new page inside the frame (after the first) starts at its top, as with Acuity's embed.js.
  const onLoad = () => {
    const el = frame.current;
    if (!el) return;
    const now = Date.now();
    if (!firstLoad.current || now - firstLoad.current < 500) firstLoad.current = now;
    else {
      const clear = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 96;
      window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - clear) });
      setFrameStep(3);
    }
    el.contentWindow?.postMessage("acuity:init", "*");
  };

  /** The booking is made: shown confirmed, and kept for this tab. */
  const showDone = (done: Done) => {
    try {
      const kept: Kept = { ...done, at: Date.now(), session: new URLSearchParams(window.location.search).get("session") };
      sessionStorage.setItem(DONE_KEY, JSON.stringify(kept));
    } catch {}
    setBooked(done);
  };

  // Booked and paid on the site (BookFlow): confirmed.
  const bookedOnSite = (made: SiteBooked) => {
    sendGender(made.appointment, made.typeId, genderRef.current);
    showDone({ appointment: made.appointment, name: made.name, typeId: made.typeId });
  };

  const toSteps = () => requestAnimationFrame(() => document.querySelector(".bsteps")?.scrollIntoView({ block: "start" }));

  // A time chosen in the site's picker: Acuity's scheduler opens on it.
  const pickTime = (time: string) => {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{4}$/.test(time)) return setPlain(true);
    setLastDay(time.slice(0, 10));
    setPicked(time);
    setGiven(null);
    setGone(null);
    // With the site's own details step, that comes next; without it, Acuity's "Your Information".
    if (session) saveVisit({ step: detailsFirst ? VISIT_STEP.details : VISIT_STEP.confirm, session: session.id, time });
    toSteps();
  };

  // The gender answer: the therapist, and with it the times, follow from it.
  const pickGender = (answer: string) => {
    setGender(answer);
    setPicked(null);
    setGone(null);
    setGiven(null);
    try {
      sessionStorage.setItem(GENDER_KEY, answer);
    } catch {}
    toSteps();
  };

  const changeGender = () => {
    setGender("");
    setPicked(null);
    setGone(null);
    setGiven(null);
    setLastDay("");
    try {
      sessionStorage.removeItem(GENDER_KEY);
    } catch {}
    toSteps();
  };

  const changeTime = () => {
    setPicked(null);
    toSteps();
  };

  /**
   * From the details step to Acuity: first, is the time still free? Someone may have booked it, or the
   * therapist blocked it, while they typed. If it has gone they choose another on the same day; if the
   * check can't be made they go on, and Acuity checks again before payment.
   */
  const toAcuity = async (ready: Details) => {
    if (!session || !picked) return;
    const query = new URLSearchParams({ s: session.id, t: picked, ...(therapist ? { c: therapist.id } : {}) });
    const free = await fetch(`/api/gift/book-check?${query}`, { signal: AbortSignal.timeout(8000) })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { free?: boolean | null } | null) => j?.free ?? null, () => null);
    if (free === false) {
      setGone(picked);
      setPicked(null);
      toSteps();
      return;
    }
    saveVisit({ step: VISIT_STEP.confirm });
    setGiven(ready);
    toSteps();
  };

  const pick = (id: string) => {
    window.history.pushState(null, "", `${window.location.pathname}?session=${id}`);
    setSessionId(id);
    setPicked(null);
    setGone(null);
    setLastDay("");
    // The next choice opens above the long session list: bring it into view.
    toSteps();
  };

  const showAll = () => {
    window.history.pushState(null, "", window.location.pathname);
    setSessionId(null);
    setPicked(null);
    setGone(null);
    setLastDay("");
    toSteps();
  };

  /** Another booking, from the confirmation: back to every session. */
  const bookAnother = () => {
    try {
      sessionStorage.removeItem(DONE_KEY);
    } catch {}
    setBooked(null);
    showAll();
  };

  /** The time picker: always with Square's checkout, otherwise until a time is chosen. */
  const choosing = Boolean(session) && !booked && (onSite || (!picked && !plain));
  const steps = ["Session", ...(stretch ? ["Therapist"] : []), ...STEPS];
  /** Where "Time" starts: after the session, and the therapist question on stretch sessions. */
  const off = stretch ? 2 : 1;
  const step = booked
    ? steps.length + 1
    : !session
      ? 1
      : needGender
        ? 2
        : onSite
          ? siteStep + off
          : picked
            ? // With the details asked on the site, Acuity's "Your information" (only "Continue to payment") is part of paying.
              (detailsFirst && given ? 3 : frameStep) + off
            : plain
              ? 0
              : 1 + off;
  /** A step already done that can be gone back to, and how. */
  const backTo = (name: string): (() => void) | undefined =>
    booked
      ? undefined
      : name === "Session"
        ? showAll
        : name === "Therapist"
          ? changeGender
          : name === "Time" && picked && !onSite
            ? changeTime
            : name === "Details" && given && !onSite
              ? () => (setGiven(null), toSteps())
              : undefined;
  const asking = Boolean(session && picked) && !booked && !onSite && detailsFirst && !given;
  const showFrame = ready && session && !needGender && !booked && !onSite && !asking && (Boolean(picked) || plain);

  // How far this visit got: looking at times, and later Acuity's payment step (as far as its height tells, see frameStep).
  const looking = choosing && !onSite ? session?.id : undefined;
  useEffect(() => {
    if (looking) saveVisit({ step: VISIT_STEP.time, session: looking });
  }, [looking]);
  const paying = Boolean(detailsFirst ? given : picked) && showFrame && !booked && frameStep === 3;
  useEffect(() => {
    if (paying) saveVisit({ step: VISIT_STEP.pay });
  }, [paying]);

  return (
    <section id="book" className="blk panel booking">
      <div className="wrap booking__wrap">
        <header className="booking__head">
          <div>
            <p className="booking__label">Book online</p>
            <h1 className="booking__title">Book your session</h1>
          </div>
          <p className="booking__note">Private, one-on-one · Instant email confirmation · Free reschedule with 48 hours notice</p>
          <a className="booking__track" href={TRACK_URL}>
            Already booked? <strong>{TRACK_LABEL}</strong>
          </a>
        </header>

        {/* What to know before booking, above the scheduler (the full list is under it). */}
        <ul className="booking__before" aria-label="Before you book">
          <li>
            <strong>Socks are compulsory:</strong> bring a clean, unworn pair (grip socks $15 at reception)
          </li>
          <li>
            <strong>Changes:</strong> 48 hours notice for a full refund (<a href="/refund-and-cancellation-policy">policy</a>)
          </li>
        </ul>

        <div className="booking__bar" aria-live="polite">
          {booked ? (
            <p className="booking__picked">
              <span className="booking__label">Booked</span>
              <strong>{booked.name}</strong>
            </p>
          ) : session ? (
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

        {(session || booked) && (
          <ol className="bsteps" aria-label="Booking steps">
            {steps.map((name, i) => {
              const done = i + 1 < step;
              const go = done ? backTo(name) : undefined;
              const inner = (
                <>
                  <span className="bsteps__n" aria-hidden="true">
                    {done ? "✓" : i + 1}
                  </span>
                  <span className="bsteps__name">{name}</span>
                </>
              );
              return (
                <li key={name} className={done ? "is-done" : i + 1 === step ? "is-now" : undefined} aria-current={i + 1 === step ? "step" : undefined}>
                  {go ? (
                    <button type="button" className="bsteps__go" onClick={go} aria-label={`${name}: change`}>
                      {inner}
                    </button>
                  ) : (
                    inner
                  )}
                </li>
              );
            })}
          </ol>
        )}

        <div className="booking__frame">
          {ready && !booked && picked && !onSite && (
            <div className="bf__chosen bf__chosen--frame bf__chosen--list">
              <p className="bf__chosen-row">
                <span>
                  <span className="booking__label">Your time</span>
                  <strong>{whenText(picked)}</strong>
                </span>
                <button type="button" className="booking__all" onClick={changeTime}>
                  Change time
                </button>
              </p>
            </div>
          )}
          {gone && !picked && choosing && !onSite && (
            <p className="sq__alert booking__gone" role="alert">
              Sorry, {whenText(gone)} isn&rsquo;t free any more: it was just booked or blocked out. Please choose another time.
            </p>
          )}
          {!ready ? (
            <div className="booking__loading" aria-hidden="true" />
          ) : booked ? (
            <BookingDone key={booked.appointment} done={booked} onAnother={bookAnother} />
          ) : !session ? (
            <SessionPicker onPick={pick} />
          ) : session && needGender ? (
            <TherapistStep onPick={pickGender} />
          ) : session && choosing ? (
            <BookFlow
              key={`${session.id} ${therapist?.id ?? ""}`}
              session={session}
              therapist={therapist?.id}
              onStep={setSiteStep}
              onBooked={bookedOnSite}
              onTime={onSite ? undefined : pickTime}
              onFail={onSite ? undefined : () => setPlain(true)}
              startDay={lastDay || undefined}
            />
          ) : session && picked && asking ? (
            <DetailsFirst
              value={details}
              onChange={setDetails}
              onSave={(typed) => saveVisit({ step: VISIT_STEP.details, details: typed })}
              onContinue={toAcuity}
            />
          ) : showFrame ? (
            <iframe
              key={src}
              ref={frame}
              src={src}
              title={session ? `Book ${session.name}` : "Book a StretchFLEX session"}
              width="100%"
              height="1000"
              style={height ? { height } : undefined}
              allow="payment"
              loading="eager"
              onLoad={onLoad}
            />
          ) : null}
        </div>

        <p className="booking__help">
          Trouble booking? Call us on <a href={PHONE.href}>{PHONE.label}</a>, Monday to Friday 8:30 am to 5:30 pm.
        </p>
      </div>
    </section>
  );
}
