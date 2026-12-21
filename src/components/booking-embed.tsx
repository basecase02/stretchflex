"use client";

import "@/styles/booking.css";
import { useEffect, useRef, useState } from "react";
import { BookFlow, whenText, type SiteBooked } from "@/components/book-flow";
import { DetailsFirst } from "@/components/details-first";
import { SessionPicker } from "@/components/session-picker";
import { SessionQuestions, asksQuestions } from "@/components/session-questions";
import { TherapistStep } from "@/components/therapist-step";
import { ACUITY_URL, BOOKABLE, INTRO_SESSION, PHONE } from "@/content/site";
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
 * phone and email, 3 payment, all in Acuity, then 4 the questions, on this
 * page (SessionQuestions). Acuity can't take payment before its own forms, so
 * the question forms are "internal use only" there and asked here once Acuity
 * says the booking is made; the answers go back onto the booking.
 *
 * Stretch sessions start with one more step (21 December 2026, the studio's
 * strict rule): the gender question, then only that therapist's free times,
 * women Biljana's, everyone else Ray's (src/lib/therapist.ts). Acuity opens on
 * that therapist's calendar, so the booking, and every email Acuity sends about
 * it, names the right therapist from the start. The answer is written onto the
 * booking as soon as Acuity says it's made (/api/gift/booking-gender) and isn't
 * asked again with the other questions.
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
 * with the name and phone filled in, so they are saved even if the client never
 * pays. Off since 21 December 2026, at the studio's request: the details are
 * asked once, in Acuity (which won't take the email from here, so it was typed
 * twice). ?details=first shows it. How far each visit gets is saved either way,
 * without names, for the studio's page (src/lib/booking-visit.ts); keep
 * ASKS_DETAILS in api/gift/unfinished-report.ts the same as this.
 */
const DETAILS_FIRST = false;

/** Acuity's scheduler by its own address, which can open on a chosen time. */
const ACUITY_AT = "https://app.acuityscheduling.com/schedule/3754a413";

/** A booking made here whose questions aren't answered yet; kept for this tab, so a reload doesn't lose step 4. */
type Pending = { appointment: string; typeId?: number; name: string; restored?: boolean; manage?: string; gender?: string };
const PENDING_KEY = "stretchflex-questions";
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

const STEPS = ["Time", "Your details", "Pay", "Quick questions"];

export function BookingEmbed() {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [booked, setBooked] = useState<Pending | null>(null);
  const [answered, setAnswered] = useState(false);
  const [onSite, setOnSite] = useState(SITE_CHECKOUT);
  const [siteStep, setSiteStep] = useState(1);
  /** The time chosen in the site's picker, as Acuity writes it; the scheduler opens on it. */
  const [picked, setPicked] = useState<string | null>(null);
  const [detailsFirst, setDetailsFirst] = useState(DETAILS_FIRST);
  const [details, setDetails] = useState<Details>({ firstName: "", lastName: "", phone: "", email: "" });
  /** The details as they were handed to Acuity; null while they are still being asked. */
  const [given, setGiven] = useState<Details | null>(null);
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
      const saved = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? "null") as Pending | null;
      if (saved?.appointment) setBooked({ ...saved, restored: true });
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
  // Acuity fills in the name and phone from its address, but not the email (tried 20 December 2026), so that isn't sent.
  const filled = given
    ? `&${new URLSearchParams(Object.entries({ firstName: given.firstName.trim(), lastName: given.lastName.trim(), phone: given.phone.trim() }).filter(([, v]) => v))}`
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

      // Step 4: the questions, in place of the scheduler.
      const typeId = known?.acuityId ?? sessionRef.current?.acuityId;
      if (!booked.appointment || !/^\d{1,12}$/.test(booked.id) || !asksQuestions(typeId)) return;
      sendGender(booked.id, typeId, genderRef.current);
      const pending: Pending = { appointment: booked.id, typeId, name: known?.name ?? booked.name, gender: genderRef.current || undefined };
      try {
        sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
      } catch {}
      setAnswered(false);
      setBooked(pending);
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

  // Booked and paid on the site (BookFlow): on to step 4.
  const bookedOnSite = (made: SiteBooked) => {
    sendGender(made.appointment, made.typeId, genderRef.current);
    const pending: Pending = { ...made, restored: true, gender: genderRef.current || undefined };
    try {
      sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
    } catch {}
    setAnswered(false);
    setBooked(pending);
  };

  const useCode = () => {
    window.history.pushState(null, "", `${window.location.pathname}?session=${sessionId}&pay=code`);
    setOnSite(false);
    setPlain(true);
  };

  const toSteps = () => requestAnimationFrame(() => document.querySelector(".bsteps")?.scrollIntoView({ block: "start" }));

  // A time chosen in the site's picker: Acuity's scheduler opens on it.
  const pickTime = (time: string) => {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{4}$/.test(time)) return setPlain(true);
    setLastDay(time.slice(0, 10));
    setPicked(time);
    setGiven(null);
    // With the site's own details step, that comes next; without it, Acuity's "Your Information".
    if (session) saveVisit({ step: detailsFirst ? VISIT_STEP.details : VISIT_STEP.confirm, session: session.id, time });
    toSteps();
  };

  // The gender answer: the therapist, and with it the times, follow from it.
  const pickGender = (answer: string) => {
    setGender(answer);
    setPicked(null);
    setGiven(null);
    try {
      sessionStorage.setItem(GENDER_KEY, answer);
    } catch {}
    toSteps();
  };

  const changeGender = () => {
    setGender("");
    setPicked(null);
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

  const finished = () => {
    setAnswered(true);
    try {
      sessionStorage.removeItem(PENDING_KEY);
    } catch {}
  };

  const pick = (id: string) => {
    window.history.pushState(null, "", `${window.location.pathname}?session=${id}`);
    setSessionId(id);
    setPicked(null);
    setLastDay("");
  };

  const showAll = () => {
    window.history.pushState(null, "", window.location.pathname);
    setSessionId(null);
    setPicked(null);
    setLastDay("");
    if (answered) setBooked(null);
  };

  /** Step 1 on the site: always with Square's checkout, otherwise until a time is chosen. */
  const choosing = Boolean(session) && !booked && (onSite || (!picked && !plain));
  const withTherapist = booked ? Boolean(booked.gender && booked.typeId && STRETCH_TYPES.includes(booked.typeId)) : stretch;
  const steps = withTherapist ? ["Therapist", ...STEPS] : STEPS;
  const off = withTherapist ? 1 : 0;
  const step = booked
    ? answered
      ? steps.length + 1
      : steps.length
    : !session
      ? 0
      : needGender
        ? 1
        : onSite
          ? siteStep + off
          : picked
            ? frameStep + off
            : plain
              ? 0
              : 1 + off;
  // The scheduler stays loaded under step 4, and comes back once it's done (Acuity's confirmation, with add to calendar).
  const asking = Boolean(session && picked) && !booked && !onSite && detailsFirst && !given;
  const showFrame = ready && session && !needGender && !booked?.restored && !onSite && !asking && (Boolean(picked) || plain);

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
        </header>

        {/* What to know before booking, above the scheduler (the full list is under it). */}
        <ul className="booking__before" aria-label="Before you book">
          <li>
            <strong>Socks are compulsory:</strong> bring a clean, unworn pair (grip socks $15 at reception)
          </li>
          <li>
            <strong>After you pay:</strong> 30 seconds of questions, so your therapist can prepare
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
          ) : booked ? (
            <p className="booking__picked">
              <span className="booking__label">Booked</span>
              <strong>{booked.name}</strong>
            </p>
          ) : (
            <p className="booking__picked booking__picked--hint">Choose your session, then a time that suits you.</p>
          )}
        </div>

        {(session || booked) && (
          <ol className="bsteps" aria-label="Booking steps">
            {steps.map((name, i) => (
              <li key={name} className={i + 1 < step ? "is-done" : i + 1 === step ? "is-now" : undefined} aria-current={i + 1 === step ? "step" : undefined}>
                <span className="bsteps__n" aria-hidden="true">
                  {i + 1 < step ? "✓" : i + 1}
                </span>
                <span className="bsteps__name">
                  {name}
                  {i === steps.length - 1 && <small> 30 sec</small>}
                </span>
              </li>
            ))}
          </ol>
        )}

        <div className="booking__frame">
          {ready && !booked && ((therapist && session) || (picked && !onSite)) && (
            <div className="bf__chosen bf__chosen--frame bf__chosen--list">
              {therapist && (
                <p className="bf__chosen-row">
                  <span className="bf__who">
                    <img className="bf__face" src={therapist.photo} alt="" width={56} height={56} decoding="async" />
                    <span>
                      <span className="booking__label">Your therapist</span>
                      <strong>{therapist.name}</strong>
                    </span>
                  </span>
                  <button type="button" className="booking__all" onClick={changeGender}>
                    Change
                  </button>
                </p>
              )}
              {picked && !onSite && (
                <p className="bf__chosen-row">
                  <span>
                    <span className="booking__label">Your time</span>
                    <strong>{whenText(picked)}</strong>
                  </span>
                  <button type="button" className="booking__all" onClick={changeTime}>
                    Change time
                  </button>
                </p>
              )}
            </div>
          )}
          {booked && (
            <SessionQuestions
              key={booked.appointment}
              appointment={booked.appointment}
              typeId={booked.typeId}
              sessionName={booked.name}
              manageUrl={booked.manage}
              gender={booked.gender}
              onDone={finished}
            />
          )}
          {!ready ? (
            <div className="booking__loading" aria-hidden="true" />
          ) : !session && !booked ? (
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
              onUseCode={onSite ? useCode : undefined}
              onTime={onSite ? undefined : pickTime}
              onFail={onSite ? undefined : () => setPlain(true)}
              startDay={lastDay || undefined}
            />
          ) : session && picked && asking ? (
            <DetailsFirst
              value={details}
              onChange={setDetails}
              onSave={(typed) => saveVisit({ step: VISIT_STEP.details, details: typed })}
              onContinue={() => (saveVisit({ step: VISIT_STEP.confirm }), setGiven(details), toSteps())}
            />
          ) : showFrame ? (
            <iframe
              key={src}
              ref={frame}
              src={src}
              title={session ? `Book ${session.name}` : "Book a StretchFLEX session"}
              width="100%"
              height="1000"
              style={{ ...(height ? { height } : {}), ...(booked && !answered ? { display: "none" } : {}) }}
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
