"use client";

import { useEffect, useRef, useState } from "react";
import { COMPANY, EMAIL as STUDIO_EMAIL } from "@/content/site";
import type { Details } from "@/lib/booking-visit";
import type { Joiner } from "@/lib/join-visit";
import { GENDER_QUESTION, GENDERS } from "@/lib/session-questions";

/** As strict as Acuity's email box: no spaces, commas or semicolons (it would split the address in two). */
const EMAIL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i;
const PAUSE_MS = 800;

/**
 * The Join page's details step: name, phone and email (all required), asked on the site before
 * Acuity's checkout, and a box to tick to agree to them being kept. Once it is ticked they are
 * saved as they are typed (src/lib/join-visit.ts), so the studio has them even if the member never
 * pays; nothing typed before is kept, the box is never ticked for them, and Continue needs it. The
 * booking page's own step, in the same look, with the same checks and the same box
 * (src/components/details-first.tsx): Acuity's cart then opens with all three filled in, and only
 * asks for "Continue to payment".
 *
 * Under them, the studio's gender question, in its own words and with its own answers, as the
 * booking page asks it before the times (src/components/therapist-step.tsx): the therapist is
 * chosen from it (women with Biljana, everyone else with Ray). Asked here once, it is kept with
 * the membership and handed to the booking page, so a member isn't asked again when they book
 * (src/lib/gender-answer.ts). It never goes to Acuity's checkout in the link.
 *
 * Under the box to agree, on a tap, the collection notice the Privacy Act asks for where details
 * are collected (Australian Privacy Principle 5): who collects them, why, what happens without
 * them, who they are shared with and where, and how to see or correct them or complain (the
 * Privacy Policy).
 *
 * No <form>, so the ad pixels on the page don't read what is typed here.
 */
export function JoinDetails({
  value, onChange, onSave, onContinue,
}: {
  value: Joiner;
  onChange: (value: Joiner) => void;
  /** Called with what is typed so far; calling it again with the same is harmless. */
  onSave: (value: Joiner) => void;
  /** Called with the details as they go on: the phone in international form (+61…). */
  onContinue: (value: Joiner) => void;
}) {
  const [error, setError] = useState("");
  /** Continue was tapped with no answer to the gender question: it is pointed out. */
  const [noGender, setNoGender] = useState(false);
  const [busy, setBusy] = useState(false);
  /** The box to agree to the details being kept: nothing is saved until it is ticked. */
  const [agreed, setAgreed] = useState(false);
  const [noTick, setNoTick] = useState(false);
  const saveRef = useRef(() => {});
  saveRef.current = () => {
    if (agreed) onSave(value);
  };

  // Saved when they pause (and as soon as they tick the box)…
  useEffect(() => {
    const timer = setTimeout(() => saveRef.current(), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [value, agreed]);

  // …and at once when they leave the page, switch app or go back a step.
  useEffect(() => {
    const leave = () => document.visibilityState === "hidden" && saveRef.current();
    const gone = () => saveRef.current();
    document.addEventListener("visibilitychange", leave);
    window.addEventListener("pagehide", gone);
    return () => {
      document.removeEventListener("visibilitychange", leave);
      window.removeEventListener("pagehide", gone);
      gone();
    };
  }, []);

  const next = async () => {
    if (busy) return;
    if (!value.firstName.trim() || !value.lastName.trim()) return setError("Add your first and last name.");
    if (!value.phone.trim()) return setError("Add your phone number, so we can reach you about your membership.");
    setBusy(true);
    try {
      const { isValidPhoneNumber, parsePhoneNumber } = await import("libphonenumber-js/min");
      if (!isValidPhoneNumber(value.phone.trim(), "AU")) return setError("Check your phone number. A mobile looks like 0412 345 678.");
      if (!EMAIL.test(value.email.trim())) return setError("Check your email address.");
      if (!GENDERS.includes(value.gender as never)) return setNoGender(true), setError("Choose one answer, so we can match you with your therapist.");
      if (!agreed) return setNoTick(true), setError("Tick the box to agree, so we can set up your membership.");
      onSave(value);
      onContinue({ firstName: value.firstName.trim(), lastName: value.lastName.trim(), email: value.email.trim(), phone: parsePhoneNumber(value.phone.trim(), "AU").number, gender: value.gender });
    } finally {
      setBusy(false);
    }
  };

  const field = (key: keyof Details, label: string, type: string, autoComplete: string) => (
    <label className="bf__field">
      <span>{label}</span>
      <input
        type={type}
        name={`bf-${key}`}
        autoComplete={autoComplete}
        inputMode={type === "tel" ? "tel" : type === "email" ? "email" : undefined}
        maxLength={key === "email" ? 120 : 60}
        aria-required="true"
        value={value[key]}
        onChange={(e) => (onChange({ ...value, [key]: e.target.value }), setError(""))}
        onKeyDown={(e) => e.key === "Enter" && next()}
      />
    </label>
  );

  return (
    <div className="bf mjoin__details">
      <h2 className="pick__title">Your details</h2>
      <p className="bf__lead">We&rsquo;ll email your membership code.</p>
      <div className="bf__fields bf__fields--details">
        {field("firstName", "First name", "text", "given-name")}
        {field("lastName", "Last name", "text", "family-name")}
        {field("phone", "Phone", "tel", "tel")}
        {field("email", "Email", "email", "email")}
      </div>
      {/* The studio's own question and answers. Radios, so one is chosen and it can be changed; no <form> around them. */}
      <fieldset className={`sq__q mjoin__gender${noGender && !value.gender ? " sq__q--missing" : ""}`}>
        <legend>{GENDER_QUESTION}</legend>
        <p className="sq__why">We ask so we can match you with your therapist.</p>
        <div className="sq__opts">
          {GENDERS.map((g) => (
            <label key={g} className="sq__opt">
              <input type="radio" name="bf-gender" value={g} checked={value.gender === g} onChange={() => (onChange({ ...value, gender: g }), setNoGender(false), setError(""))} />
              <span>{g}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {/* The booking page's own box (DetailsFirst), worded for a membership. Never ticked for them. */}
      <label className={`sq__check bf__agree${noTick && !agreed ? " sq__q--missing" : ""}`}>
        <input type="checkbox" checked={agreed} aria-required="true" onChange={(e) => (setAgreed(e.target.checked), setNoTick(false), setError(""))} />
        <span>
          I agree to StretchFLEX keeping these details and contacting me about this membership, including if I don&rsquo;t finish joining. See our{" "}
          <a href="/privacy-policy" target="_blank" rel="noopener">
            privacy policy<span className="sr-only"> (opens in a new tab)</span>
          </a>
          .
        </span>
      </label>
      {/* The collection notice (Australian Privacy Principle 5), in full, on a tap. */}
      <details className="mjoin__more">
        <summary>How we use your details</summary>
        <p>
          StretchFLEX ({COMPANY.name}) collects your name, phone number and email address to set up and manage your membership, and to contact you about it, and your gender to match you with your
          therapist. Once you tick the box, they are saved as you type: if you don&rsquo;t finish joining, we may contact you to help, and we delete them after 12 months. Without them we can&rsquo;t set up a membership.
        </p>
        <p>We share them with our booking and payment system, Acuity Scheduling, and with our email and IT providers. Some of these store information in the United States.</p>
        <p>
          To see or correct your details, to tell us not to contact you, or to make a complaint, email <a href={STUDIO_EMAIL.href}>{STUDIO_EMAIL.label}</a>. Our Privacy Policy has more.
        </p>
      </details>
      {error && (
        <p className="sq__alert" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="btn btn--lg bf__pay" onClick={next} disabled={busy}>
        Continue to payment
      </button>
    </div>
  );
}
