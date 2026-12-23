"use client";

import "@/styles/booking.css";
import { useEffect, useState } from "react";
import { whenText } from "@/components/book-flow";
import { SessionQuestions } from "@/components/session-questions";
import { PHONE } from "@/content/site";

type Need = { typeId: number; session: string; time: string; answered: boolean };

/**
 * /before-your-session?r=<booking number>&k=<token>: the questions for the
 * therapist (health, focus, first visit), on their own page. Linked from the
 * booking confirmation (without k, for 6 hours after booking) and from the
 * client's emails (with k, until the session). The answers go onto the booking
 * in Acuity (api/gift/answers.ts), where the studio sees them.
 */
export function BeforeYourSession() {
  const [state, setState] = useState<"loading" | "asking" | "done" | "error">("loading");
  const [need, setNeed] = useState<Need | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState({ r: "", k: "" });

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const r = (q.get("r") ?? "").trim();
    const k = (q.get("k") ?? "").trim();
    setQuery({ r, k });
    if (!/^\d{1,12}$/.test(r)) {
      setError(`This link is missing its booking reference. Please use the link in your confirmation email, or call us on ${PHONE.label}.`);
      return setState("error");
    }
    fetch(`/api/gift/booking-questions?${new URLSearchParams(k ? { r, k } : { r })}`)
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as Need & { error?: string };
        if (!res.ok) throw new Error(data.error || `We couldn't open your questions. Please call us on ${PHONE.label}.`);
        setNeed(data);
        setState(data.answered ? "done" : "asking");
      })
      .catch((e) => {
        setError((e as Error).message);
        setState("error");
      });
  }, []);

  return (
    <section className="blk panel booking">
      <div className="wrap booking__wrap">
        <header className="booking__head">
          <div>
            <p className="booking__label">Your booking</p>
            <h1 className="booking__title">Before your session</h1>
          </div>
          <p className="booking__note">About a minute · Your therapist reads it before you arrive</p>
        </header>

        <div className="booking__frame">
          {state === "loading" ? (
            <div className="bf" aria-live="polite">
              <div className="bf__wait" aria-hidden="true" />
            </div>
          ) : state === "error" ? (
            <div className="bf">
              <h2 className="pick__title">We couldn&rsquo;t open this</h2>
              <p className="bf__lead">{error}</p>
            </div>
          ) : state === "done" && need ? (
            <div className="sq sq--done">
              <p className="sq__tick" aria-hidden="true">
                ✓
              </p>
              <h2 className="sq__title">Thanks, all done</h2>
              <p className="sq__lead">
                Your therapist will read your answers before your session: {need.session}
                {need.time ? `, ${whenText(need.time)}` : ""}.
              </p>
              <div className="done__actions">
                <a className="btn" href={`/my-bookings?${new URLSearchParams(query.k ? query : { r: query.r })}`}>
                  See your bookings
                </a>
              </div>
            </div>
          ) : need ? (
            <SessionQuestions
              appointment={query.r}
              token={query.k || undefined}
              typeId={need.typeId}
              sessionName={need.session}
              when={need.time ? whenText(need.time) : undefined}
              onDone={() => setState("done")}
            />
          ) : null}
        </div>

        <p className="booking__help">
          Rather tell us by phone? Call <a href={PHONE.href}>{PHONE.label}</a>, Monday to Friday 8:30 am to 5:30 pm.
        </p>
      </div>
    </section>
  );
}
