"use client";

import { useEffect, useRef, useState } from "react";
import type { Details } from "@/lib/booking-visit";

/** As strict as Acuity's email box: no spaces, commas or semicolons (it would split the address in two). */
const EMAIL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i;
const PAUSE_MS = 800;

/**
 * Step 2 on the site: name, phone and email (all required), and a box to tick to agree to them
 * being kept (26 December 2026: Australian Privacy Principle 5 and the Spam Act's consent; the box
 * is never ticked for them, and Continue needs it). Once it is ticked they are saved as they are
 * typed (src/lib/booking-visit.ts), so the studio has them even if the client never pays; nothing
 * typed before is kept. Acuity keeps nothing before payment and its frame can't be read from
 * here, so the details have to be asked on the page; Acuity's scheduler then
 * opens with the name, phone and email filled in. They are checked here as Acuity
 * checks them (its phone box uses libphonenumber too), so Acuity never sends the
 * client back to fix them: its "Your information" step only needs "Continue to payment".
 *
 * No <form>, so the ad pixels on the page don't read what is typed here.
 */
export function DetailsFirst({
  value, onChange, onSave, onContinue,
}: {
  value: Details;
  onChange: (value: Details) => void;
  /** Called with what is typed so far; calling it again with the same is harmless. */
  onSave: (value: Details) => void;
  /** Called with the details as they go to Acuity: the phone in international form (+61…). May take a moment (the time is checked). */
  onContinue: (value: Details) => void | Promise<void>;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  /** The box to agree to the details being kept: nothing is saved until it is ticked. */
  const [agreed, setAgreed] = useState(false);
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
    if (!EMAIL.test(value.email.trim())) return setError("Check your email address.");
    if (!value.phone.trim()) return setError("Add your phone number, so we can reach you about your booking.");
    const { isValidPhoneNumber, parsePhoneNumber } = await import("libphonenumber-js/min");
    if (!isValidPhoneNumber(value.phone.trim(), "AU")) return setError("Check your phone number. A mobile looks like 0412 345 678.");
    if (!agreed) return setError("Tick the box to agree, so we can take your booking.");
    const phone = parsePhoneNumber(value.phone.trim(), "AU").number;
    onSave(value);
    setBusy(true);
    try {
      await onContinue({ ...value, phone });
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
    <div className="bf">
      <h2 className="pick__title">Your details</h2>
      <p className="bf__lead">We&rsquo;ll email your confirmation and a reminder before your session.</p>
      <div className="bf__fields bf__fields--details">
        {field("firstName", "First name", "text", "given-name")}
        {field("lastName", "Last name", "text", "family-name")}
        {field("phone", "Phone", "tel", "tel")}
        {field("email", "Email", "email", "email")}
      </div>
      <label className="sq__check bf__agree">
        <input type="checkbox" checked={agreed} aria-required="true" onChange={(e) => (setAgreed(e.target.checked), setError(""))} />
        <span>
          I agree to StretchFLEX keeping these details and contacting me about this booking, including if I don&rsquo;t finish it. See our{" "}
          <a href="/privacy-policy" target="_blank" rel="noopener">
            privacy policy
          </a>
          .
        </span>
      </label>
      {error && (
        <p className="sq__alert" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="btn btn--lg bf__pay" onClick={next} disabled={busy}>
        {busy ? "Checking your time…" : "Continue"}
      </button>
    </div>
  );
}
