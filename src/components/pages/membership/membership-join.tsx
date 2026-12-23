"use client";

import "@/styles/booking.css";
import "@/styles/membership-join.css";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { PLANS, joinHref, minimumOf, planBySlug, type Plan } from "@/content/memberships";
import { BOOKABLE, INTRO_SESSION, PHONE } from "@/content/site";
import { ASKING_TYPES } from "@/lib/session-questions";
import { isFrom, readBooked, trackCheckout, trackPurchase, type Sale } from "@/lib/track";

/** Acuity's own checkout, opened on one membership (a private subscription there). */
const ACUITY_SHOP = "https://app.acuityscheduling.com/catalog.php?owner=40885174&action=addCart&clear=1&ref=embedded_csp&id=";

/** A booking whose questions aren't answered yet, as the booking page keeps it (PENDING_KEY in booking-embed.tsx). */
const PENDING_KEY = "stretchflex-questions";

const STEPS = ["Your membership", "Details and payment", "Book your sessions"];

const saleOf = (plan: Plan): Sale => ({ id: `membership-${plan.slug}`, name: `Membership: ${plan.name}`, value: plan.weekly });

/** The sessions a membership covers, as the booking page knows them. */
const sessionsOf = (plan: Plan) =>
  plan.sessions.flatMap(({ id }) => {
    const session = BOOKABLE.find((s) => s.id === id);
    return session?.bookHref ? [session] : [];
  });

/**
 * Joining a membership (/membership/join?plan=revive), on the site:
 *
 * 1. the membership, what it includes and the terms that matter before paying
 *    (worded as in the Membership Terms and Conditions), with a box to agree;
 * 2. Acuity's own checkout for that membership, in a frame (the studio's
 *    choice, as for bookings and gifts: payment stays with Acuity and nobody
 *    leaves the site). Acuity bills it weekly, makes the member's code and
 *    emails it;
 * 3. once Acuity says it is paid: how to book with the code.
 *
 * Acuity resets the code's sessions every week and only lets it pay for the
 * sessions the membership names, so those terms are enforced there. The
 * minimum term is not something Acuity can hold a member to, which is why it
 * is agreed to here before paying.
 */
export function MembershipJoin() {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [ready, setReady] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [missing, setMissing] = useState(false);
  const [paying, setPaying] = useState(false);
  const [joined, setJoined] = useState(false);
  const [height, setHeight] = useState<number | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const steps = useRef<HTMLOListElement>(null);
  const loads = useRef(0);

  // The query string is read in the browser, so this page stays static.
  useEffect(() => {
    const read = () => {
      setPlan(planBySlug(new URLSearchParams(window.location.search).get("plan")));
      setPaying(false);
      setJoined(false);
      setHeight(null);
    };
    read();
    setReady(true);
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);

  const planRef = useRef(plan);
  planRef.current = plan;

  // While Acuity's checkout is open: fit the frame to it, and hear when it is paid.
  useEffect(() => {
    if (!paying) return;

    /** Scrolls the page to a point in the frame, clear of the fixed header. */
    const scrollTo = (offset: number, onlyIfHidden: boolean) => {
      const el = frame.current;
      if (!el) return;
      const clear = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 96;
      const point = el.getBoundingClientRect().top + window.scrollY + offset;
      if (onlyIfHidden && point > window.scrollY + clear && point < window.scrollY + window.innerHeight) return;
      window.scrollTo({ top: Math.max(0, point - clear) });
    };

    const onMessage = (event: MessageEvent) => {
      if (!isFrom(event.source, frame.current)) return;

      // Acuity's own messages: "sizing:<px>", "scrollTo:<px>", "scrollBy:<px>".
      if (typeof event.data === "string") {
        const [kind, value] = event.data.split(":");
        const px = parseInt(value, 10);
        if (kind === "sizing" && px > 150) setHeight(px);
        else if (kind === "scrollTo" && !Number.isNaN(px)) scrollTo(px, true);
        else if (kind === "scrollBy" && !Number.isNaN(px)) window.scrollBy({ top: px });
        return;
      }

      // Our tracking code inside Acuity (infra/acuity-conversion-code.html).
      const bought = readBooked(event.data);
      const current = planRef.current;
      if (!bought || !current) return;

      // Paid: the membership is theirs.
      if (!bought.appointment) {
        trackPurchase({ ...saleOf(current), value: bought.value ?? current.weekly }, bought.order, false);
        setJoined(true);
        return;
      }

      // A session booked straight away, with Acuity's "Use subscription": the membership paid
      // for it, so it is a booking and not a second sale. Its questions are asked on the booking page.
      const known = /^first visit/i.test(bought.name) ? INTRO_SESSION : BOOKABLE.find((s) => s.name === bought.name);
      const id = known?.id ?? bought.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      trackPurchase({ id, name: bought.name, value: 0 }, bought.order, true);
      const typeId = known?.acuityId;
      if (!/^\d{1,12}$/.test(bought.id) || (typeId && !ASKING_TYPES.includes(typeId))) return;
      try {
        sessionStorage.setItem(PENDING_KEY, JSON.stringify({ appointment: bought.id, typeId, name: known?.name ?? bought.name }));
        window.location.href = "/book-your-session";
      } catch {}
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [paying]);

  /** Brings the step bar (and the card under it) into view, clear of the fixed header. */
  const toTop = () =>
    requestAnimationFrame(() => {
      const el = steps.current ?? top.current;
      if (!el) return;
      const clear = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 96;
      window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - clear) });
    });

  useEffect(() => {
    if (joined) toTop();
  }, [joined]);

  const toPayment = () => {
    if (!plan) return;
    if (!agreed) return setMissing(true);
    trackCheckout(saleOf(plan));
    loads.current = 0;
    setHeight(null);
    setPaying(true);
    toTop();
  };

  const back = () => {
    setPaying(false);
    setJoined(false);
    toTop();
  };

  // Each new page inside the frame (after the first) starts at its top, as with Acuity's embed.js.
  const onLoad = () => {
    if (loads.current++) toTop();
    frame.current?.contentWindow?.postMessage("acuity:init", "*");
  };

  const step = !plan ? 0 : joined ? 3 : paying ? 2 : 1;
  const sessions = plan ? sessionsOf(plan) : [];

  return (
    <section id="join" className="blk panel booking">
      <div className="wrap booking__wrap">
        <header className="booking__head">
          <div>
            <p className="booking__label">StretchFLEX membership</p>
            <h1 className="booking__title">{plan ? `Join ${plan.name}` : "Join a membership"}</h1>
          </div>
          <p className="booking__note">Two sessions every week · Priority booking · Billed weekly, GST included</p>
        </header>

        <div className="booking__bar" aria-live="polite">
          {plan ? (
            <>
              <p className="booking__picked">
                <span className="booking__label">{joined ? "Joined" : "Joining"}</span>
                <strong>{plan.name}</strong>
                <span className="booking__meta">
                  {plan.price}/week · {plan.facts.join(" · ")}
                </span>
              </p>
              <a className="booking__all mjoin__all" href={`/membership#${plan.slug}`}>
                See all memberships
              </a>
            </>
          ) : (
            <p className="booking__picked booking__picked--hint">Choose your membership.</p>
          )}
        </div>

        {plan ? (
          <ol className="bsteps bsteps--3" aria-label="Joining steps" ref={steps}>
            {STEPS.map((name, i) => (
              <li key={name} className={i + 1 < step ? "is-done" : i + 1 === step ? "is-now" : undefined} aria-current={i + 1 === step ? "step" : undefined}>
                <span className="bsteps__n" aria-hidden="true">
                  {i + 1 < step ? "✓" : i + 1}
                </span>
                <span className="bsteps__name">{name}</span>
              </li>
            ))}
          </ol>
        ) : null}

        <div className="booking__frame" ref={top}>
          {!ready ? (
            <div className="booking__loading" aria-hidden="true" />
          ) : !plan ? (
            <Plans />
          ) : !paying ? (
            <div className="mjoin">
              <div className="mjoin__top">
                <p className="mjoin__art">
                  <Image src={`/images/membership/${plan.slug}-card-front.webp`} alt={`${plan.name} member card`} width={1040} height={656} sizes="(min-width: 720px) 300px, 78vw" priority />
                </p>
                <div>
                  <p className="booking__label">{plan.collection}</p>
                  <h2 className="mjoin__name">{plan.name}</h2>
                  <p className="mjoin__tag">{plan.tagline}</p>
                  <p className="mjoin__price">
                    <span className="mjoin__amount">{plan.price}</span>
                    <span className="mjoin__per">/week</span>
                    <span className="mjoin__save">Save {plan.save} every week</span>
                  </p>
                  <p className="mjoin__facts">{plan.facts.join(" · ")}</p>
                </div>
              </div>

              <div className="mjoin__cols">
                <div>
                  <h3 className="mjoin__h">Included every week</h3>
                  <ul className="mjoin__list">
                    {plan.includes.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="mjoin__h">Before you join</h3>
                  {/* Each line is a sentence of the Membership Terms and Conditions, word for word (sections 2, 3, 4 and 7), except the minimum term, which is spelled out (minimumOf). */}
                  <ul className="mjoin__list">
                    <li>Memberships are billed weekly in advance by direct debit from the account or card you nominate.</li>
                    <li>Your first payment is taken when you join, and then on the same day each week.</li>
                    <li>{minimumOf(plan)}</li>
                    <li>After the minimum term, your membership continues week to week until you cancel.</li>
                    <li>Your sessions are allocated each week and do not carry over to the following week.</li>
                    <li>Sessions cancelled with less than 24 hours notice, and missed appointments, are forfeited.</li>
                    <li>Your membership is for you only and cannot be shared or transferred.</li>
                    <li>
                      You may cancel at any time after your minimum term by giving written notice by email to <a href="mailto:info@stretchflex.au">info@stretchflex.au</a> or in person at the
                      studio.
                    </li>
                  </ul>
                </div>
              </div>

              <div className="sq__agree mjoin__agree">
                <label className={`sq__check${missing && !agreed ? " sq__q--missing" : ""}`}>
                  <input
                    type="checkbox"
                    checked={agreed}
                    onChange={(e) => {
                      setAgreed(e.target.checked);
                      setMissing(false);
                    }}
                  />
                  <span>
                    I have read and agree to the{" "}
                    <a href="/membership-terms" target="_blank" rel="noopener">
                      Membership Terms and Conditions
                    </a>
                    , the{" "}
                    <a href="/refund-and-cancellation-policy" target="_blank" rel="noopener">
                      Refund and Cancellation Policy
                    </a>{" "}
                    and the{" "}
                    <a href="/privacy-policy" target="_blank" rel="noopener">
                      Privacy Policy
                    </a>
                    .
                  </span>
                </label>
              </div>

              {missing && !agreed ? (
                <p className="sq__alert" role="alert">
                  Please tick the box to agree to the membership terms.
                </p>
              ) : null}

              <button type="button" className="btn btn--caps btn--red sq__save" onClick={toPayment}>
                Continue to payment · {plan.price}/week
              </button>
              <p className="sq__small">Secure card payment. Your membership code is shown and emailed to you as soon as you join.</p>
            </div>
          ) : (
            <>
              {joined ? (
                <div className="mjoin mjoin--done">
                  <p className="sq__booked">
                    <span className="sq__tick sq__tick--sm" aria-hidden="true">
                      ✓
                    </span>
                    <span>
                      <strong>Welcome to {plan.name}.</strong> Your membership code is in the confirmation below and in your email.
                    </span>
                  </p>
                  <h2 className="mjoin__name">Book your sessions</h2>
                  <p className="mjoin__tag">Choose your session and time, then enter your membership code at the payment step. Your sessions for the week are covered.</p>
                  <p className="mjoin__book">
                    {sessions.map((session) => (
                      <a className="btn btn--caps btn--red" href={session.bookHref} key={session.id}>
                        Book {session.name}
                      </a>
                    ))}
                  </p>
                </div>
              ) : (
                <p className="bf__chosen bf__chosen--frame">
                  <span>
                    <span className="booking__label">Joining</span>
                    <strong>
                      {plan.name} · {plan.price}/week
                    </strong>
                  </span>
                  <button type="button" className="booking__all" onClick={back}>
                    Back
                  </button>
                </p>
              )}
              <iframe
                ref={frame}
                className="mjoin__frame"
                src={`${ACUITY_SHOP}${plan.product}`}
                title={`Secure payment for your ${plan.name} membership`}
                style={height ? { height } : undefined}
                allow="payment"
                loading="eager"
                onLoad={onLoad}
              />
            </>
          )}
        </div>

        <p className="booking__help">
          Trouble joining? Call us on <a href={PHONE.href}>{PHONE.label}</a>, Monday to Friday 8:30 am to 5:30 pm.
        </p>
      </div>
    </section>
  );
}

/** No membership chosen yet (or one that doesn't exist): the six, each with its Join button. */
function Plans() {
  const groups = [...new Set(PLANS.map((plan) => plan.collection))];
  return (
    <div className="mjoin">
      {groups.map((group) => (
        <div className="mjoin__group" key={group}>
          <h2 className="mjoin__h">{group}</h2>
          <ul className="mjoin__plans">
            {PLANS.filter((plan) => plan.collection === group).map((plan) => (
              <li className="mjoin__plan" key={plan.slug}>
                <Image src={`/images/membership/${plan.slug}-card-front.webp`} alt="" width={1040} height={656} sizes="96px" />
                <span className="mjoin__plan-text">
                  <strong>{plan.name}</strong>
                  <span>
                    {plan.price}/week · {plan.facts.join(" · ")}
                  </span>
                </span>
                <a className="btn btn--caps btn--red" href={joinHref(plan.slug)}>
                  Join<span className="sr-only"> {plan.name}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
