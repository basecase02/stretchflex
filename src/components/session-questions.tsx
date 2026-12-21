"use client";

import { useEffect, useRef, useState } from "react";
import { ADDRESS, PHONE } from "@/content/site";
import {
  ASKING_TYPES, GENDER_QUESTION, LIGHT_NOTE, LIGHT_QUESTION, LIGHT_TITLE, LIGHT_TYPES, GENDERS, HEARD_FROM, POLICY_TEXT, STRETCH_TYPES, type Answers,
} from "@/lib/session-questions";

const INTRO_TYPE = 101324648;

/** Whether a booking of this Acuity type gets the questions (unknown types do). */
export const asksQuestions = (typeId?: number) => !typeId || ASKING_TYPES.includes(typeId);

type Need = "firstVisit" | "health" | "light" | "gender" | "socks" | "policy";

/**
 * Step 4 of booking, after payment: the questions Acuity used to ask before it
 * (src/lib/session-questions.ts). Shown in place of the scheduler as soon as
 * Acuity says the booking is made.
 *
 * The questions, their wording and their order are the studio's own, exactly
 * as on Acuity's forms "Before your session" and "Your therapist" (client's
 * instruction, 14 December 2026: no change to any question or note).
 *
 * No <form>, plain input names and a neutral button, so the ad pixels on the
 * page never see these answers (privacy policy, section 5).
 */
export function SessionQuestions({
  appointment, typeId, sessionName, manageUrl, gender: given, onDone,
}: {
  appointment: string;
  typeId?: number;
  sessionName: string;
  /** Acuity's page for the booking (add to calendar, change it), when the scheduler isn't on the page to show it. */
  manageUrl?: string;
  /** The gender answer, when it was asked before the times (step 1 on stretch sessions): not asked again. */
  gender?: string;
  onDone: () => void;
}) {
  const stretch = !typeId || STRETCH_TYPES.includes(typeId);
  const askFirst = typeId !== INTRO_TYPE;
  const withLight = Boolean(typeId) && LIGHT_TYPES.includes(typeId!);

  const [firstVisit, setFirstVisit] = useState<"yes" | "no" | "">(askFirst ? "" : "yes");
  const [focus, setFocus] = useState("");
  const [health, setHealth] = useState("");
  const askedFirst = stretch && GENDERS.includes(given as never);
  const [gender, setGender] = useState(askedFirst ? given! : "");
  /** Five steps when the therapist was chosen first, four otherwise. */
  const total = askedFirst ? 5 : 4;
  const [light, setLight] = useState<"yes" | "no" | "">("");
  const [heardFrom, setHeardFrom] = useState("");
  const [socks, setSocks] = useState(false);
  const [policy, setPolicy] = useState(false);
  const [missing, setMissing] = useState<Need[]>([]);
  const [state, setState] = useState<"asking" | "saving" | "error" | "done">("asking");
  const [error, setError] = useState("");
  const top = useRef<HTMLDivElement>(null);

  const touched = Boolean(firstVisit && askFirst) || Boolean(focus) || Boolean(health) || Boolean(gender && !askedFirst) || socks || policy;

  // Bring the step into view when it appears and when it's finished.
  useEffect(() => {
    const el = top.current;
    if (!el) return;
    const clear = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 96;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - clear), behavior: reduce ? "auto" : "smooth" });
  }, [state === "done"]);

  // Leaving before saving: the browser asks once, since the therapist needs these.
  useEffect(() => {
    if (state === "done") return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [state]);

  const needs = (): Need[] => {
    const out: Need[] = [];
    if (!firstVisit) out.push("firstVisit");
    if (!health.trim()) out.push("health");
    if (withLight && !light) out.push("light");
    if (stretch && !gender) out.push("gender");
    if (!socks) out.push("socks");
    if (!policy) out.push("policy");
    return out;
  };

  // A missing answer clears itself as soon as it's given.
  useEffect(() => {
    if (missing.length) setMissing(needs());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstVisit, health, light, gender, socks, policy]);

  const save = async () => {
    const left = needs();
    setMissing(left);
    if (left.length) {
      document.getElementById(`sq-${left[0]}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const answers: Answers = {
      firstVisit: firstVisit || "yes",
      health: health.trim(),
      focus: focus.trim(),
      socks,
      policy,
      heardFrom,
      gender: stretch ? gender : "",
      light: withLight ? light : "",
    };
    setState("saving");
    setError("");
    try {
      const res = await fetch("/api/gift/booking-answers", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ appointment, answers }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error || "We couldn't save that just now.");
      setState("done");
      onDone();
    } catch (e) {
      setError((e as Error).message);
      setState("error");
    }
  };

  const flag = (n: Need) => (missing.includes(n) ? " sq__q--missing" : "");

  if (state === "done") {
    return (
      <div className="sq sq--done" ref={top}>
        <p className="sq__tick" aria-hidden="true">✓</p>
        <h2 className="sq__title">All set. See you soon!</h2>
        <p className="sq__lead">Your therapist will read this before your session. Your confirmation email has the date, time and a link to change it.</p>
        <ul className="sq__bring" aria-label="What to bring">
          <li>
            <strong>Clean socks</strong> (compulsory; grip socks are $15 at reception)
          </li>
          <li>
            <strong>Clothes you can move in</strong>, like activewear
          </li>
          <li>
            <strong>Arrive 5 minutes early</strong> at {ADDRESS}
          </li>
        </ul>
        {manageUrl && /^https:\/\/[a-z.]*acuityscheduling\.com\//.test(manageUrl) && (
          <p className="sq__small">
            <a href={manageUrl} target="_blank" rel="noopener">
              View your booking or add it to your calendar
            </a>
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="sq" ref={top}>
      <div className="sq__booked" role="status">
        <span className="sq__tick sq__tick--sm" aria-hidden="true">✓</span>
        <span>
          <strong>You&rsquo;re booked: {sessionName}.</strong> Your confirmation email is on its way.
        </span>
      </div>

      <div className="sq__progress" aria-hidden="true">
        <span style={{ width: `${((total - 1) / total) * 100}%` }} />
      </div>
      <p className="booking__label">
        Step {total} of {total} · about 30 seconds
      </p>
      <h2 className="sq__title">Before your session</h2>
      <p className="sq__lead">
        A few quick questions so your therapist can tailor your session. Please wear comfortable activewear and bring a clean, unworn pair of socks.
      </p>

      {askFirst && (
        <fieldset className={`sq__q${flag("firstVisit")}`} id="sq-firstVisit">
          <legend>
            Is this your first visit to StretchFLEX? <span className="sq__req">*</span>
          </legend>
          <div className="sq__opts">
            {(["yes", "no"] as const).map((v) => (
              <label key={v} className="sq__opt">
                <input type="radio" name="sq-a" checked={firstVisit === v} onChange={() => setFirstVisit(v)} />
                <span>{v === "yes" ? "Yes" : "No"}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <div className={`sq__q${flag("health")}`} id="sq-health">
        <label className="sq__label" htmlFor="sq-c">
          Any injuries, surgery or health conditions we should know about? (Write &quot;None&quot; if not) <span className="sq__req">*</span>
        </label>
        <textarea id="sq-c" className="sq__text" name="sq-c" rows={3} maxLength={2000} autoComplete="off" value={health} onChange={(e) => setHealth(e.target.value)} />
      </div>

      <div className="sq__q">
        <label className="sq__label" htmlFor="sq-b">
          What would you like to work on? (Tight areas, goals, training or sport)
        </label>
        <input id="sq-b" className="sq__text" type="text" name="sq-b" maxLength={300} autoComplete="off" value={focus} onChange={(e) => setFocus(e.target.value)} />
      </div>

      <div className="sq__q sq__agree">
        <label className={`sq__check${missing.includes("socks") ? " sq__q--missing" : ""}`} id="sq-socks">
          <input type="checkbox" checked={socks} onChange={(e) => setSocks(e.target.checked)} />
          <span>
            I will bring a clean, unworn pair of socks (compulsory for hygiene and grip; StretchFLEX grip socks are $15 at reception){" "}
            <span className="sq__req">*</span>
          </span>
        </label>
        <label className={`sq__check${missing.includes("policy") ? " sq__q--missing" : ""}`} id="sq-policy">
          <input type="checkbox" checked={policy} onChange={(e) => setPolicy(e.target.checked)} />
          <span>
            I agree to the <a href="/refund-and-cancellation-policy" target="_blank" rel="noopener">cancellation policy</a>: {POLICY_TEXT}{" "}
            <span className="sq__req">*</span>
          </span>
        </label>
      </div>

      <div className="sq__q">
        <label className="sq__label" htmlFor="sq-e">
          How did you hear about StretchFLEX?
        </label>
        <select id="sq-e" name="sq-e" className="sq__text sq__select" value={heardFrom} onChange={(e) => setHeardFrom(e.target.value)}>
          <option value="">Choose one</option>
          {HEARD_FROM.map((h) => (
            <option key={h}>{h}</option>
          ))}
        </select>
      </div>

      {withLight && (
        <>
          <h3 className="sq__sub">{LIGHT_TITLE}</h3>
          <p className="sq__why">{LIGHT_NOTE}</p>
          <fieldset className={`sq__q sq__q--sub${flag("light")}`} id="sq-light">
            <legend>
              {LIGHT_QUESTION} <span className="sq__req">*</span>
            </legend>
            <div className="sq__opts">
              {(["yes", "no"] as const).map((v) => (
                <label key={v} className="sq__opt">
                  <input type="radio" name="sq-f" checked={light === v} onChange={() => setLight(v)} />
                  <span>{v === "yes" ? "Yes" : "No"}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </>
      )}

      {stretch && !askedFirst && (
        <>
          <h3 className="sq__sub">Your therapist</h3>
          <p className="sq__why">We ask so we can match you with your therapist.</p>
          <fieldset className={`sq__q sq__q--sub${flag("gender")}`} id="sq-gender">
            <legend>
              {GENDER_QUESTION} <span className="sq__req">*</span>
            </legend>
            <div className="sq__opts">
              {GENDERS.map((g) => (
                <label key={g} className="sq__opt">
                  <input type="radio" name="sq-d" checked={gender === g} onChange={() => setGender(g)} />
                  <span>{g}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </>
      )}

      {missing.length > 0 && (
        <p className="sq__alert" role="alert">
          {missing.length === 1 ? "One answer to go" : `${missing.length} answers to go`}: they&rsquo;re marked in red above.
        </p>
      )}
      {state === "error" && (
        <p className="sq__alert" role="alert">
          {error} Please try again, or call us on <a href={PHONE.href}>{PHONE.label}</a>. Your booking is safe either way.
        </p>
      )}

      <button type="button" className="btn btn--lg sq__save" onClick={save} disabled={state === "saving"} aria-busy={state === "saving"}>
        {state === "saving" ? "Saving…" : "Save and finish"}
      </button>
      {!touched && <p className="sq__small">Takes about 30 seconds.</p>}
    </div>
  );
}
