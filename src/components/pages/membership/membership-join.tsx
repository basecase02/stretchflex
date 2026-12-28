"use client";

import "@/styles/booking.css";
import "@/styles/membership-join.css";
import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { MEMBER_PAGE, PLANS, factsOf, joinHref, minimumTotalOf, planBySlug, type Fact, type Plan } from "@/content/memberships";
import { ADDRESS, BOOKABLE, COMPANY, INTRO_SESSION, PHONE, TAGLINE } from "@/content/site";
import type { Details } from "@/lib/booking-visit";
import { finishJoin, JOIN_STEP, keptJoinDetails, saveJoin, type Joiner, joinVisitId } from "@/lib/join-visit";
import { giveSignInEmail } from "@/lib/member-mark";
import { ASKING_TYPES } from "@/lib/session-questions";
import { isFrom, readBooked, trackCheckout, trackPurchase, type Sale } from "@/lib/track";
import { JoinDetails } from "./join-details";
import { NamedCard } from "./named-card";

/**
 * Acuity's own checkout, opened on one membership (a private subscription there).
 * showHeader=false leaves out Acuity's "Your cart (0)" bar, so the cart shows once: on the
 * screen after "Add to cart", with the details and the payment. clearCart: never in the cart twice.
 */
const ACUITY_SHOP = (product: number) => `https://app.acuityscheduling.com/catalog/3754a413/?productId=${product}&clearCart=true&showHeader=false&ref=embedded_csp`;
/** …with the name, phone and email typed on the page: Acuity's cart opens with all three filled in (as its scheduler does on the booking page). The gender answer is never put in the link. */
const ACUITY_SHOP_FOR = (product: number, who: Details) =>
  `${ACUITY_SHOP(product)}&${new URLSearchParams(Object.entries({ firstName: who.firstName, lastName: who.lastName, phone: who.phone, email: who.email }).filter(([, v]) => v))}`;

/**
 * Where the card is taken. Acuity's own checkout, in a frame on this page (the way it has been), or
 * Square's own payment page (api/gift/member-square.ts), which is what lets a member's pause and cancel
 * be made by the site itself. Square's page is shown in the same window on this page, so nobody leaves
 * the site to pay (the user's word, 27 December 2026: it must look like Acuity's did). Square is used
 * when the site is built for it (NEXT_PUBLIC_MEMBER_BILLING=square), or, to try it before then, when the
 * address ends in &pay=square. The server has the last word: if Square isn't on there, the page pays in
 * Acuity all the same.
 */
const SQUARE_BUILD = process.env.NEXT_PUBLIC_MEMBER_BILLING === "square";
/** A visit's id (src/lib/join-visit.ts), as it comes back in the address from Square's payment page. */
const VISIT = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** A booking whose questions aren't answered yet, as the booking page keeps it (PENDING_KEY in booking-embed.tsx). */
const PENDING_KEY = "stretchflex-questions";

/** Short enough for four in a row on a small phone. */
const STEPS = ["Membership", "Your details", "Payment", "Book sessions"];
const NO_DETAILS: Joiner = { firstName: "", lastName: "", phone: "", email: "", gender: "" };

/** The page's own small drawings: one stroke, one size, so the facts and the checkout read as one set. */
type Drawing = Fact["key"] | "lock" | "shield" | "pin";
const DRAWINGS: Record<Drawing, ReactNode> = {
  // The same charge, again and again.
  debit: (
    <>
      <path d="M17 3.5l3.5 3.5L17 10.5" />
      <path d="M3.5 11.5V10a3 3 0 0 1 3-3h14" />
      <path d="M7 20.5L3.5 17 7 13.5" />
      <path d="M20.5 12.5V14a3 3 0 0 1-3 3h-14" />
    </>
  ),
  // A set length of time.
  term: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  book: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
      <path d="M8 3v4M16 3v4M3.5 10.5h17" />
    </>
  ),
  pause: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M10 9v6M14 9v6" />
    </>
  ),
  cancel: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9.2 9.2l5.6 5.6M14.8 9.2l-5.6 5.6" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3l7 2.8V11c0 4.3-2.8 7.9-7 9.5C7.8 18.9 5 15.3 5 11V5.8L12 3z" />
      <path d="M9 11.8l2.2 2.2L15.2 10" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s-6.5-5.4-6.5-10.4a6.5 6.5 0 0 1 13 0C18.5 15.6 12 21 12 21z" />
      <circle cx="12" cy="10.5" r="2.3" />
    </>
  ),
};

function Draw({ name }: { name: Drawing }) {
  return (
    <svg className="mjoin__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {DRAWINGS[name]}
    </svg>
  );
}

const saleOf = (plan: Plan): Sale => ({ id: `membership-${plan.slug}`, name: `Membership: ${plan.name}`, value: plan.weekly });

/** The sessions a membership covers, as the booking page knows them. */
const sessionsOf = (plan: Plan) =>
  plan.sessions.flatMap(({ id }) => {
    const session = BOOKABLE.find((s) => s.id === id);
    return session?.bookHref ? [session] : [];
  });

/**
 * Joining a membership (/membership/join?plan=revive), a step at a time, as a session is booked
 * (src/components/booking-embed.tsx: the site asks the details, Acuity takes the payment):
 *
 * 1. the member card, how it works (the weekly charge, the lock-in, booking, the hold, cancelling)
 *    and the box to agree: Acuity can't hold a member to the minimum term, so it is agreed to here;
 * 2. name, phone and email, and the studio's gender question (it picks the therapist), on the site
 *    (JoinDetails), saved as they are given so the studio has them even if the member never pays
 *    (src/lib/join-visit.ts);
 * 3. Acuity's own "Add to cart" screen for that membership, then its cart, opened with the details
 *    filled in, and its card form (payment stays with Acuity, the studio's choice). Acuity bills
 *    it weekly, makes the member's code and emails it;
 * 4. once paid: how to book with the code, and the member's own page.
 *
 * Paid is heard from our code inside Acuity's confirmation (infra/acuity-conversion-code.html)
 * and confirmed by the server, which also hears it from Acuity's webhook (api/gift/membership.ts).
 * If that message never comes, the page asks the server while the checkout is open.
 * The steps are buttons: each goes to its step.
 *
 * Paying on Square (SQUARE_BUILD above), step 3 is Square's payment page in the checkout window: the
 * server makes it for this membership and these details (name, phone and email already filled in, so
 * only the card is asked), and the window opens it. Paid, Square sends its window to /membership-paid
 * (public/membership-paid.html), which tells this page; the page then asks the server until it says
 * "paid". Opened full size instead (the link under the window), Square comes back with the visit's id
 * in the address (&paid=…) and the same asking follows.
 */
export function MembershipJoin() {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [ready, setReady] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [missing, setMissing] = useState(false);
  /** The step on screen: 1 how it works and the box to agree, 2 the details, 3 Acuity's checkout. */
  const [stage, setStage] = useState<1 | 2 | 3>(1);
  const [details, setDetails] = useState<Joiner>(NO_DETAILS);
  /** The details as they were handed to the payment page; null while they are still being asked, or changed since: "Payment" in the steps then opens only once they are given again. */
  const [given, setGiven] = useState<Joiner | null>(null);
  /** Acuity's screen: its product with "Add to cart", then (after the first move it reports) the cart and payment. */
  const [inCart, setInCart] = useState(false);
  const [joined, setJoined] = useState(false);
  /** Acuity itself said "paid", so its confirmation (with the code) is what its window shows. Not so when the server said it first. */
  const [confirmed, setConfirmed] = useState(false);
  const [hint, setHint] = useState("");
  const [height, setHeight] = useState<number | null>(null);
  /** A new key opens Acuity afresh, back on its "Add to cart" screen. */
  const [frameKey, setFrameKey] = useState(0);
  /** Acuity's first screen has arrived. Until then the space behind the frame says it is loading. */
  const [loaded, setLoaded] = useState(false);
  /** The card is taken on Square's payment page, not in Acuity's frame. */
  const [square, setSquare] = useState(SQUARE_BUILD);
  /** Back from Square's payment page: the visit it was for. The server is asked whether it is paid. */
  const [returned, setReturned] = useState("");
  /** Asked for a while, and not paid yet: the way back to the payment page is offered. */
  const [slow, setSlow] = useState(false);
  /** Square's payment page is being made and opened. */
  const [opening, setOpening] = useState(false);
  const [payError, setPayError] = useState("");
  /** Square's payment page for this visit: shown in the checkout window, as Acuity's checkout is. */
  const [payUrl, setPayUrl] = useState("");
  /** Square's page has arrived in the window. Until then the space behind it says it is loading. */
  const [payLoaded, setPayLoaded] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const payFrame = useRef<HTMLIFrameElement>(null);
  const agree = useRef<HTMLInputElement>(null);
  const pay = useRef<HTMLDivElement>(null);
  const done = useRef<HTMLDivElement>(null);
  const steps = useRef<HTMLOListElement>(null);
  const started = useRef(0);
  const checkout = useRef(false);
  /** Paid has been heard once: it can be heard again (the server first, then Acuity's confirmation). */
  const welcomed = useRef(false);

  // The query string is read in the browser, so this page stays static.
  useEffect(() => {
    const read = () => {
      const query = new URLSearchParams(window.location.search);
      const chosen = planBySlug(query.get("plan"));
      // Back from Square's payment page: the terms were agreed and the details given before going there.
      const back = chosen && VISIT.test(query.get("paid") ?? "") ? (query.get("paid") as string) : "";
      const kept = chosen ? keptJoinDetails(chosen.slug) : NO_DETAILS;
      if (chosen?.slug !== planRef.current?.slug) setLoaded(false);
      setPlan(chosen);
      if (chosen) saveJoin(chosen.slug, JOIN_STEP.terms);
      setDetails(kept);
      setSquare(SQUARE_BUILD || query.get("pay") === "square" || Boolean(back));
      setReturned(back);
      setSlow(false);
      setOpening(false);
      setPayError("");
      setPayUrl("");
      setPayLoaded(false);
      setGiven(back && kept.firstName ? kept : null);
      setStage(back ? 3 : 1);
      setAgreed(Boolean(back));
      setMissing(false);
      setInCart(false);
      setJoined(false);
      setConfirmed(false);
      setHint("");
      setHeight(null);
      started.current = Date.now();
      checkout.current = false;
      welcomed.current = false;
    };
    read();
    setReady(true);
    window.addEventListener("popstate", read);
    // Back from Square with the browser's own Back button, the page can come back just as it was left: mid "Opening…".
    const shown = (event: PageTransitionEvent) => {
      if (event.persisted) setOpening(false);
    };
    window.addEventListener("pageshow", shown);
    return () => {
      window.removeEventListener("popstate", read);
      window.removeEventListener("pageshow", shown);
    };
  }, []);

  const planRef = useRef(plan);
  planRef.current = plan;

  /** Scrolls the page to an element (or a point in it), clear of the fixed header. */
  const scrollToEl = (el: HTMLElement | null, offset = 0, onlyIfHidden = false) => {
    if (!el) return;
    const clear = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 96;
    const point = el.getBoundingClientRect().top + window.scrollY + offset;
    if (onlyIfHidden && point > window.scrollY + clear && point < window.scrollY + window.innerHeight) return;
    window.scrollTo({ top: Math.max(0, point - clear), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  /** Paid. `acuityOrder`: Acuity's order id when its confirmation said so, for the studio's count of joins. */
  const welcome = (order: string, value?: number | null, acuityOrder = "page") => {
    const current = planRef.current;
    if (!current) return;
    if (acuityOrder !== "page") setConfirmed(true);
    // Heard a second time: still one sale.
    if (welcomed.current) return;
    welcomed.current = true;
    trackPurchase({ ...saleOf(current), value: value ?? current.weekly }, order, false);
    // "Book" on the next screen opens the member page: its sign-in starts with the email they joined with
    // (read before the visit is closed, which forgets what was typed).
    giveSignInEmail(keptJoinDetails(current.slug).email);
    finishJoin(current.slug, acuityOrder);
    // The line under the steps still says how to pay ("Tap Add to cart…"): it has been done.
    setHint("");
    setJoined(true);
  };

  // Acuity's frame: fit it to its screen, follow it to the cart, and hear when it is paid.
  useEffect(() => {
    if (!plan) return;
    const onMessage = (event: MessageEvent) => {
      if (!isFrom(event.source, frame.current)) return;

      // Acuity's own messages: "sizing:<px>", "scrollTo:<px>" (sent as it moves to a new screen), "scrollBy:<px>".
      if (typeof event.data === "string") {
        const [kind, value] = event.data.split(":");
        const px = parseInt(value, 10);
        if (kind === "sizing" && px > 150) setHeight(px);
        else if (kind === "scrollTo" && !Number.isNaN(px)) {
          setInCart(true);
          if (planRef.current) saveJoin(planRef.current.slug, JOIN_STEP.cart);
          scrollToEl(frame.current, px, true);
        } else if (kind === "scrollBy" && !Number.isNaN(px)) window.scrollBy({ top: px });
        return;
      }

      // Our tracking code inside Acuity (infra/acuity-conversion-code.html).
      const bought = readBooked(event.data);
      const current = planRef.current;
      if (!bought || !current) return;

      // Paid: the membership is theirs. The server is told too, so the member is saved even if Acuity's webhook is late.
      if (!bought.appointment) {
        welcome(bought.order, bought.value, bought.id);
        fetch(`/api/gift/membership-paid?p=${encodeURIComponent(current.slug)}&o=${encodeURIComponent(bought.id)}`, { cache: "no-store" }).catch(() => {});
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
  }, [plan]);

  // In the cart and not yet heard of as paid: ask the server now and then (its answer comes from Acuity's webhook).
  useEffect(() => {
    if (!plan || !inCart || joined) return;
    let stop = false;
    const since = started.current;
    const ask = async () => {
      if (stop || Date.now() - since > 45 * 60_000) return;
      try {
        const r = await fetch(`/api/gift/membership-paid?p=${encodeURIComponent(plan.slug)}&since=${since}&v=${encodeURIComponent(joinVisitId(plan.slug))}`, { cache: "no-store" });
        const body = (await r.json()) as { paid?: boolean };
        if (!stop && body.paid) return welcome(`membership-${plan.slug}-${since}`);
      } catch {}
      if (!stop) timer = window.setTimeout(ask, 6000);
    };
    let timer = window.setTimeout(ask, 6000);
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [plan, inCart, joined]);

  // Back from Square's payment page: ask the server until it says this visit's membership is paid.
  useEffect(() => {
    if (!plan || !returned || joined) return;
    let stop = false;
    const began = Date.now();
    const ask = async () => {
      if (stop) return;
      try {
        const r = await fetch(`/api/gift/membership-paid?p=${encodeURIComponent(plan.slug)}&v=${encodeURIComponent(returned)}&sq=1`, { cache: "no-store" });
        const body = (await r.json()) as { paid?: boolean };
        if (!stop && body.paid) {
          // The visit's id has done its work: out of the address, so a reload starts clean.
          window.history.replaceState(null, "", `${window.location.pathname}?plan=${encodeURIComponent(plan.slug)}`);
          return welcome(`membership-${plan.slug}-${returned}`);
        }
      } catch {}
      if (stop) return;
      const waited = Date.now() - began;
      if (waited > 20_000) setSlow(true);
      if (waited < 30 * 60_000) timer = window.setTimeout(ask, waited < 60_000 ? 3000 : 8000);
    };
    let timer = window.setTimeout(ask, 200);
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [plan, returned, joined]);

  // Square's payment page, once paid, sends its window to /membership-paid (public/membership-paid.html),
  // which says so here: the window is closed and the server is asked, as when coming back from Square full size.
  useEffect(() => {
    if (!plan) return;
    const onPaid = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || !isFrom(event.source, payFrame.current)) return;
      const said = event.data as { stretchflexPaid?: unknown; plan?: unknown } | null;
      if (!said || typeof said !== "object" || said.plan !== plan.slug || said.stretchflexPaid !== joinVisitId(plan.slug)) return;
      setPayUrl("");
      setSlow(false);
      // The line under the steps still says to add the card: that is done.
      setHint("");
      setReturned(String(said.stretchflexPaid));
      // The long window is now a short note: it is brought into view (they were at the bottom of Square's page).
      requestAnimationFrame(() => scrollToEl(steps.current));
    };
    window.addEventListener("message", onPaid);
    return () => window.removeEventListener("message", onPaid);
  }, [plan]);

  // Square's payment page is open in the window: the server is asked now and then as well, in case Square's
  // page never hands back by itself (the same safety net Acuity's checkout has above).
  useEffect(() => {
    if (!plan || !payUrl || returned || joined) return;
    let stop = false;
    const visit = joinVisitId(plan.slug);
    const began = Date.now();
    const ask = async () => {
      if (stop) return;
      // Not while the tab is out of sight: nobody is paying in it.
      if (!document.hidden) {
        try {
          const r = await fetch(`/api/gift/membership-paid?p=${encodeURIComponent(plan.slug)}&v=${encodeURIComponent(visit)}&sq=1`, { cache: "no-store" });
          const body = (await r.json()) as { paid?: boolean };
          if (!stop && body.paid) return welcome(`membership-${plan.slug}-${visit}`);
        } catch {}
      }
      const waited = Date.now() - began;
      if (!stop && waited < 45 * 60_000) timer = window.setTimeout(ask, waited < 10 * 60_000 ? 10_000 : 30_000);
    };
    let timer = window.setTimeout(ask, 10_000);
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [plan, payUrl, returned, joined]);

  useEffect(() => {
    if (joined) requestAnimationFrame(() => scrollToEl(done.current ?? steps.current));
  }, [joined]);

  const onAgree = (on: boolean) => {
    setAgreed(on);
    setMissing(false);
    setHint("");
    if (on && plan && !checkout.current) {
      checkout.current = true;
      trackCheckout(saleOf(plan));
    }
  };

  /** Points at the box to tick (from Continue, or a later step tapped before it's ticked). */
  const askToAgree = () => {
    setMissing(true);
    scrollToEl(agree.current?.closest(".mjoin__agree") as HTMLElement | null, 0, true);
    window.setTimeout(() => agree.current?.focus({ preventScroll: true }), 350);
  };

  /** Moves to a step. Acuity's screen is opened afresh each time it is shown, on "Add to cart" with an empty cart. */
  const show = (to: 1 | 2 | 3) => {
    if (to === stage) return scrollToEl(steps.current);
    if (to === 3 || stage === 3) {
      setInCart(false);
      setHeight(null);
      setLoaded(false);
      setPayLoaded(false);
      if (to === 3) setFrameKey((k) => k + 1);
    }
    setStage(to);
  };

  // A new step starts at its top.
  const shown = useRef(stage);
  useEffect(() => {
    if (shown.current === stage) return;
    shown.current = stage;
    requestAnimationFrame(() => scrollToEl(steps.current));
  }, [stage]);

  /** From step 1: on to the details, once the box is ticked. */
  const toDetails = () => {
    if (!plan) return;
    if (!agreed) return askToAgree();
    saveJoin(plan.slug, JOIN_STEP.details);
    show(2);
  };

  /** Square's payment page for this membership and these details, made by the server; the checkout window opens it. */
  const goToSquare = async (who: Joiner) => {
    if (!plan || opening) return;
    setOpening(true);
    setPayError("");
    // The window opens on the server's answer each time, never on a page made for earlier details.
    setPayUrl("");
    try {
      const r = await fetch("/api/gift/membership-checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: joinVisitId(plan.slug), plan: plan.slug, ...who }) });
      const body = (await r.json().catch(() => ({}))) as { url?: string; paid?: boolean; billing?: string; error?: string };
      if (r.ok && body.url) {
        setPayLoaded(false);
        setPayUrl(body.url);
        setReturned("");
        setSlow(false);
        setHint("Your details are already filled in. Add your card, then tap Pay.");
      } else if (r.ok && body.paid) setReturned(joinVisitId(plan.slug));
      else if (r.ok && body.billing === "acuity") {
        // Square isn't on at the server: pay in Acuity, as before.
        setSquare(false);
        saveJoin(plan.slug, JOIN_STEP.addToCart);
        setFrameKey((k) => k + 1);
        setHint("Tap Add to cart, then Continue to payment. Your details are already filled in.");
      } else setPayError(body.error ?? `We couldn’t open the payment page. Please try again, or call us on ${PHONE.label}.`);
    } catch {
      setPayError(`We couldn’t reach StretchFLEX just now. Please try again, or call us on ${PHONE.label}.`);
    }
    setOpening(false);
  };

  /** From step 2: on to Acuity, which opens with the details filled in. (On Square: straight to its payment page.) */
  const toPay = (who: Joiner) => {
    if (!plan) return;
    setGiven(who);
    if (square) {
      saveJoin(plan.slug, JOIN_STEP.cart);
      show(3);
      return void goToSquare(who);
    }
    saveJoin(plan.slug, JOIN_STEP.addToCart);
    show(3);
    setHint("Tap Add to cart, then Continue to payment. Your details are already filled in.");
  };

  const goTo = (i: number) => {
    setHint("");
    if (joined) return scrollToEl(i === 2 ? pay.current : (done.current ?? steps.current));
    if (i === 0) return show(1);
    if (i === 3) return setHint("Book your sessions opens once you’ve paid.");
    if (!agreed) {
      if (stage !== 1) setStage(1);
      return window.setTimeout(askToAgree, stage === 1 ? 0 : 60);
    }
    if (i === 1) return toDetails();
    if (given) return show(3);
    toDetails();
    setHint("Add your details to go on to payment.");
  };

  // Each new page inside the frame (after the first) starts at its top, as with Acuity's embed.js.
  const onLoad = () => {
    setLoaded(true);
    frame.current?.contentWindow?.postMessage("acuity:init", "*");
  };

  const step = !plan ? 0 : joined ? 4 : stage;
  const sessions = plan ? sessionsOf(plan) : [];

  return (
    <section id="join" className="blk panel booking">
      {/* Acuity's servers are far from Perth. Finding them, and reaching them where the browser shares the
          connection with the frame, starts with the page's own HTML, not when the frame is made. React
          moves these to the head. Written as tags, so they are in the exported page itself. */}
      <link rel="preconnect" href="https://app.acuityscheduling.com" />
      <link rel="dns-prefetch" href="https://assets.squarespace.com" />
      <link rel="dns-prefetch" href="https://js.stripe.com" />
      {/* Paying on Square: its payment page and card boxes come from these two. */}
      {square ? <link rel="preconnect" href="https://checkout.square.site" /> : null}
      {square ? <link rel="dns-prefetch" href="https://web.squarecdn.com" /> : null}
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
                {joined ? null : <span className="mjoin__total">{minimumTotalOf(plan)}</span>}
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
          <>
            <ol className="bsteps mjoin__steps" aria-label="Joining steps" ref={steps}>
              {STEPS.map((name, i) => (
                <li key={name} className={i + 1 < step ? "is-done" : i + 1 === step ? "is-now" : undefined}>
                  <button type="button" className="mjoin__step" onClick={() => goTo(i)} aria-current={i + 1 === step ? "step" : undefined}>
                    <span className="bsteps__n" aria-hidden="true">
                      {i + 1 < step ? "✓" : i + 1}
                    </span>
                    <span className="bsteps__name">{name}</span>
                  </button>
                </li>
              ))}
            </ol>
            <p className="mjoin__hint" role="status" aria-live="polite">
              {hint}
            </p>
          </>
        ) : null}

        <div className="booking__frame">
          {!ready ? (
            <div className="booking__loading" aria-hidden="true" />
          ) : !plan ? (
            <Plans />
          ) : (
            <>
              {joined ? (
                <div className="mjoin mjoin--done" ref={done}>
                  {/* One panel says it all, and their own member card is the picture: "you're in", then the one
                      thing to do next. Short on purpose (the user's word: a phone must not read as a wall of text). */}
                  <div className="mjoin__hero on-dark">
                    <p className="mjoin__in">
                      <span className="sq__tick sq__tick--sm" aria-hidden="true">
                        ✓
                      </span>
                      Welcome to {plan.name}
                    </p>
                    <p className="mjoin__card mjoin__hero-card">
                      {/* Their own name on it, where the card's picture says "MEMBER NAME". */}
                      <NamedCard slug={plan.slug} plan={plan.name} name={given ? `${given.firstName} ${given.lastName}` : ""} sizes="(min-width: 720px) 300px, 280px" />
                    </p>
                    <div className="mjoin__hero-words">
                      <h2 className="mjoin__name">You’re in{given?.firstName.trim() ? `, ${given.firstName.trim()}` : ""}.</h2>
                      {/* The membership's own tagline (memberships.ts). */}
                      <p className="mjoin__hero-tag">{plan.tagline}</p>
                      {/* A member books on their member page: signed in once, they are asked only the time
                          (member-book.tsx), so no code is typed and nothing is paid. */}
                      <p className="mjoin__book">
                        {sessions.map((session) => (
                          <a className="btn btn--caps btn--red" href={`${MEMBER_PAGE}?book=${session.id}`} key={session.id}>
                            Book {session.name}
                          </a>
                        ))}
                      </p>
                      <p className="mjoin__hero-how">Sign in with your email, then pick a time. Nothing more to pay.</p>
                    </div>
                  </div>
                  {/* The studio's own tagline (site.ts) as the sign-off, and where the code is. */}
                  <p className="mjoin__h mjoin__hero-sign">{TAGLINE}</p>
                  <p className="mjoin__account">
                    {square ? "Your welcome email is on its way." : `Your membership code is in ${confirmed ? "the confirmation below and in your email" : "your email"}.`}
                  </p>
                </div>
              ) : stage === 2 ? (
                <JoinDetails value={details} onChange={(typed) => (setDetails(typed), setGiven(null))} onSave={(typed) => saveJoin(plan.slug, JOIN_STEP.details, typed)} onContinue={toPay} />
              ) : stage === 1 ? (
                /* Before any details are asked: the member card, how it works and the box to agree.
                   Acuity's own screen (step 3) has no place for a picture or a box to agree. */
                <div className="mjoin__start">
                  {/* The member card beside the heading on a phone; on a wider screen the card stands alone on the left. */}
                  <div className="mjoin__intro">
                    <p className="mjoin__card">
                      <Image src={`/images/membership/${plan.slug}-card-front.webp`} alt={`${plan.name} member card`} width={1040} height={656} sizes="(min-width: 720px) 168px, 120px" priority />
                    </p>
                    <div className="mjoin__lead">
                      <h2 className="mjoin__title">How it works</h2>
                      <p className="mjoin__sub">Five things to know before you join.</p>
                    </div>
                  </div>
                  {/* What Acuity's own details don't say in so many words: the card is charged by itself each
                      week, the lock-in and the weekly saving, members book their own sessions, and how the
                      hold and cancelling work. */}
                  <dl className="mjoin__how">
                    {factsOf(plan, true).map((fact) => (
                      <div key={fact.key}>
                        <dt>
                          <Draw name={fact.key} />
                          {fact.label}
                        </dt>
                        <dd>{fact.text}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="sq__agree mjoin__agree">
                    <label className={`sq__check${missing && !agreed ? " sq__q--missing" : ""}`}>
                      <input ref={agree} type="checkbox" checked={agreed} onChange={(e) => onAgree(e.target.checked)} />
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
                  <button type="button" className="btn btn--lg mjoin__next" onClick={toDetails}>
                    Continue
                  </button>
                </div>
              ) : null}

              {/* While the first two steps are read and typed, Acuity's screen is fetched out of sight, so its
                  files are already in the browser when step 3 opens it for real (with the details). */}
              {stage < 3 && !joined && !square ? <iframe className="mjoin__warm" src={ACUITY_SHOP(plan.product)} title="Secure checkout, loading" aria-hidden="true" tabIndex={-1} loading="eager" /> : null}

              {square && stage === 3 && !joined ? (
                /* Paying on Square: its payment page in the checkout window (as Acuity's is); once paid, the wait while the payment is confirmed. */
                <div className="mjoin__pay" ref={pay}>
                  <ul className="mjoin__trust">
                    <li>
                      <Draw name="shield" />
                      <span>Card details go straight to our payment provider. We never see or store them.</span>
                    </li>
                    <li>
                      <Draw name="pin" />
                      <span>
                        StretchFLEX is operated by {COMPANY.name}, ABN {COMPANY.abn}. {ADDRESS}.
                      </span>
                    </li>
                    {/* Square's page, just under this, has small print of its own ("You may cancel at any time"). The
                        studio's rule on cancelling, agreed to at step 1, is said again here in the same words. */}
                    {factsOf(plan, true)
                      .filter((fact) => fact.key === "cancel")
                      .map((fact) => (
                        <li key={fact.key} className="mjoin__trust-rule">
                          <Draw name={fact.key} />
                          <span>
                            <strong>{fact.label}:</strong> {fact.text}
                          </span>
                        </li>
                      ))}
                  </ul>
                  {payUrl && !returned ? (
                    <>
                      <div className="mjoin__window">
                        {/* Behind the frame, which is see-through until Square draws its page over it. */}
                        {payLoaded ? null : (
                          <p className="mjoin__wait">
                            <Draw name="lock" />
                            Loading secure checkout…
                          </p>
                        )}
                        {/* Square's page is always 13px taller than the window it is given (seen on its own page, 27 December
                            2026), so left to itself it scrolled inside the window by those 13px: a wheel or a finger over it
                            moved that and not our page, which felt stuck. Told not to scroll, every wheel and swipe over it
                            moves our page. The window is tall enough for the whole of Square's page (membership-join.css).
                            (Editors mark "scrolling" as old. It stays: nothing else stops another site's page scrolling.) */}
                        <iframe
                          ref={payFrame}
                          className="mjoin__frame mjoin__frame--sq"
                          src={payUrl}
                          title={`Secure payment for your ${plan.name} membership`}
                          allow="payment"
                          loading="eager"
                          scrolling="no"
                          onLoad={() => setPayLoaded(true)}
                        />
                      </div>
                      {/* A browser that won't show Square's page inside another page still has a way to pay. */}
                      <p className="mjoin__sq-other">
                        Payment not showing? <a href={payUrl}>Open the secure payment page</a>.
                      </p>
                    </>
                  ) : (
                    <div className="mjoin__sq" aria-live="polite">
                      {returned && !slow ? (
                        <p className="mjoin__sq-wait">
                          <Draw name="lock" />
                          Confirming your payment…
                        </p>
                      ) : (
                        <>
                          <p className="mjoin__sq-what">
                            <strong>{plan.name} membership</strong>
                            <span>{plan.price} a week</span>
                          </p>
                          <p className="mjoin__sq-note">
                            {returned ? "We haven’t seen a payment yet. If you paid, stay here: this page updates by itself." : "Your payment opens right here, on Square’s secure checkout."}
                          </p>
                          {payError ? (
                            <p className="sq__alert" role="alert">
                              {payError}
                            </p>
                          ) : null}
                          <button type="button" className="btn btn--lg mjoin__next" onClick={() => (given ? goToSquare(given) : show(2))} disabled={opening}>
                            {opening ? "Opening secure payment…" : returned ? "Go to payment again" : "Continue to secure payment"}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              ) : null}

              {!square && (stage === 3 || joined) ? (
                /* Once paid, Acuity's window is shown only with its confirmation in it: never its cart under the welcome.
                   It stays loaded out of sight meanwhile, so a confirmation that arrives late still shows. */
                <div className={`mjoin__pay${joined && !confirmed ? " mjoin__pay--wait" : ""}`} ref={pay}>
                  {/* Before paying: where the card details go, and who the studio is (privacy policy, section 1; the terms' first line). */}
                  {joined ? null : (
                    <ul className="mjoin__trust">
                      <li>
                        <Draw name="shield" />
                        <span>Card details go straight to our payment provider. We never see or store them.</span>
                      </li>
                      <li>
                        <Draw name="pin" />
                        <span>
                          StretchFLEX is operated by {COMPANY.name}, ABN {COMPANY.abn}. {ADDRESS}.
                        </span>
                      </li>
                    </ul>
                  )}
                  <div className="mjoin__window">
                    {/* Behind the frame, which is see-through until Acuity draws its screen over it. */}
                    {loaded || joined ? null : (
                      <p className="mjoin__wait">
                        <Draw name="lock" />
                        Loading secure checkout…
                      </p>
                    )}
                    <iframe
                      key={frameKey}
                      ref={frame}
                      className="mjoin__frame"
                      src={given ? ACUITY_SHOP_FOR(plan.product, given) : ACUITY_SHOP(plan.product)}
                      title={`Secure payment for your ${plan.name} membership`}
                      style={height ? { height } : undefined}
                      allow="payment"
                      loading="eager"
                      onLoad={onLoad}
                    />
                    {/* Acuity's cart starts with its own link back to its list of products ("Products & Packages"), which
                        leaves the membership's steps. It can't be taken out of Acuity's screen from here, so it is covered. */}
                    {inCart ? <span className="mjoin__cover" aria-hidden="true" /> : null}
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>

        <p className="booking__help">
          Trouble joining? Call us on <a href={PHONE.href}>{PHONE.label}</a>, Monday to Friday 8:30 am to 5:30 pm. Already a member? <a href={MEMBER_PAGE}>Your member page</a>.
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
