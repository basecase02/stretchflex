"use client";

import { useEffect, useRef, useState } from "react";
import { BookFlow, whenText } from "@/components/book-flow";
import { BookingDone, type Done } from "@/components/booking-done";
import { TherapistStep } from "@/components/therapist-step";
import { BOOKABLE, PHONE } from "@/content/site";
import { isGender } from "@/lib/gender-answer";
import { STRETCH_TYPES } from "@/lib/session-questions";
import { therapistFor } from "@/lib/therapist";

const UNREACHABLE = "We couldn’t reach StretchFLEX just now. Check your connection and try again.";
const nothing = () => {};

/**
 * A signed-in member books a session their membership pays for, on the member page. Only the
 * time is asked: the site's own time picker (BookFlow, the one the booking page uses), then one
 * button. There are no details to type, no code and no payment screen: the server books it in
 * Acuity with the details they joined with and their membership code, which it reads from Acuity
 * itself (api/gift/membership.ts, memberBook). The booking is then confirmed exactly as on the
 * booking page (BookingDone), and Acuity tells the notify system, which emails the client and the
 * studio as for any booking.
 *
 * On a stretch session the times are one therapist's, chosen from the gender answer the member
 * gave when they joined (the studio's rule, src/lib/therapist.ts). Someone who was never asked
 * (they joined in Acuity itself) is asked once here, with the studio's own question, and the
 * answer is kept with their membership.
 */
export function MemberBook({
  sessionId, plan, left, resets, gender, onBooked, onSignedOut, onClose,
}: {
  sessionId: string;
  /** The membership that pays, e.g. "Revive". */
  plan: string;
  /** Sessions of this kind left this week; null if Acuity couldn't be asked. */
  left: number | null;
  /** When this week's sessions are replaced by new ones, in words; "" if not known. */
  resets: string;
  /** Their answer when they joined; "" if never asked. */
  gender: string;
  /** Booked: the member's page as it is now (one session fewer, the new booking). */
  onBooked: (me: Record<string, unknown>) => void;
  onSignedOut: () => void;
  onClose: () => void;
}) {
  const session = BOOKABLE.find((s) => s.id === sessionId && s.acuityId);
  const [answer, setAnswer] = useState(isGender(gender) ? gender : "");
  const [picked, setPicked] = useState<string | null>(null);
  const [lastDay, setLastDay] = useState("");
  const [gone, setGone] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  /** The bar above the frame, as on the booking page: each new view starts from it. */
  const top = useRef<HTMLDivElement>(null);

  const toTop = () =>
    requestAnimationFrame(() => {
      const el = top.current;
      if (!el) return;
      const clear = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 96;
      const y = el.getBoundingClientRect().top + window.scrollY - clear;
      if (Math.abs(window.scrollY - y) > 40) window.scrollTo({ top: Math.max(0, y) });
    });
  useEffect(() => {
    toTop();
  }, []);

  if (!session) return null;
  const stretch = STRETCH_TYPES.includes(session.acuityId!);
  const therapist = stretch && answer ? therapistFor(answer) : null;
  const asking = stretch && !answer;

  const pickTime = (time: string) => {
    setLastDay(time.slice(0, 10));
    setPicked(time);
    setGone(null);
    setError("");
    toTop();
  };

  const changeTime = () => {
    setPicked(null);
    setError("");
    toTop();
  };

  const book = async () => {
    if (!picked || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/gift/member/book", {
        method: "POST",
        headers: { "content-type": "application/json" },
        // The answer goes along only for someone asked here; the server uses the one on record if there is one.
        body: JSON.stringify({ session: session.id, time: picked, ...(isGender(gender) ? {} : { gender: answer }) }),
        credentials: "same-origin",
        cache: "no-store",
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      const made = data.booked as { appointment?: unknown; name?: unknown; time?: unknown; typeId?: unknown } | undefined;
      if (res.status === 200 && made?.appointment) {
        onBooked(data);
        setDone({ appointment: String(made.appointment), name: String(made.name ?? session.name), time: typeof made.time === "string" ? made.time : picked, typeId: Number(made.typeId) || session.acuityId });
        return;
      }
      if (res.status === 401) return onSignedOut();
      if (data.gone) {
        setGone(picked);
        setPicked(null);
        return toTop();
      }
      if (data.need === "gender") {
        setAnswer("");
        return toTop();
      }
      setError(typeof data.error === "string" && data.error ? data.error : `We couldn’t make your booking just now. Please try again, or call us on ${PHONE.label}.`);
    } catch {
      setError(UNREACHABLE);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="booking__bar" aria-live="polite" ref={top}>
        <p className="booking__picked">
          <span className="booking__label">{done ? "Booked" : "Booking"}</span>
          <strong>{session.name}</strong>
          {done ? null : (
            <span className="booking__meta">
              {session.duration} · Paid by your {plan} membership
            </span>
          )}
        </p>
        <button type="button" className="booking__all" onClick={onClose}>
          {done ? "Your bookings" : "Back"}
        </button>
      </div>

      <div className="booking__frame mbook">
        {done ? (
          <>
            <BookingDone key={done.appointment} done={done} onAnother={onClose} />
            {/* In place of the confirmation's own "Track your appointment" (hidden here, see member-account.css): their bookings are on this page. */}
            <p className="mbook__after">
              <button type="button" className="btn btn--lg" onClick={onClose}>
                See your bookings
              </button>
            </p>
          </>
        ) : left === 0 ? (
          <div className="bf mbook__say">
            <h2 className="pick__title">No sessions left this week</h2>
            <p className="bf__lead">You’ve booked this week’s {session.name} sessions.{resets ? ` New ones arrive on ${resets}.` : ""}</p>
            <button type="button" className="btn" onClick={onClose}>
              Back to your bookings
            </button>
          </div>
        ) : asking ? (
          <TherapistStep onPick={(g) => (setAnswer(g), toTop())} />
        ) : picked ? (
          <div className="bf mbook__confirm">
            <p className="bf__chosen">
              <span>
                <span className="booking__label">Your time</span>
                <strong>{whenText(picked)}</strong>
              </span>
              <button type="button" className="booking__all" onClick={changeTime} disabled={busy}>
                Change time
              </button>
            </p>
            <p className="bf__lead mbook__paid">
              <strong>Paid by your {plan} membership.</strong> Nothing to pay and no code to type.
            </p>
            {error ? (
              <p className="sq__alert" role="alert">
                {error}
              </p>
            ) : null}
            <button type="button" className="btn btn--caps btn--red sq__save mbook__go" onClick={book} disabled={busy} aria-busy={busy}>
              {busy ? "Booking…" : "Book this time"}
            </button>
          </div>
        ) : failed ? (
          <div className="bf mbook__say">
            <p className="sq__alert" role="alert">
              We couldn’t load the times just now. Please try again, or call us on <a href={PHONE.href}>{PHONE.label}</a>.
            </p>
            <button type="button" className="btn" onClick={() => setFailed(false)}>
              Try again
            </button>
          </div>
        ) : (
          <>
            {gone ? (
              <p className="sq__alert booking__gone" role="alert">
                Sorry, {whenText(gone)} isn’t free any more: it was just booked or blocked out. Please choose another time.
              </p>
            ) : null}
            <BookFlow
              key={`${session.id} ${therapist?.id ?? ""}`}
              session={session}
              therapist={therapist?.id}
              onStep={nothing}
              onBooked={nothing}
              onTime={pickTime}
              onFail={() => setFailed(true)}
              startDay={lastDay || undefined}
            />
          </>
        )}
      </div>
    </>
  );
}
