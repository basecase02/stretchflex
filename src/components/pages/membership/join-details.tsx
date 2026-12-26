"use client";

import { useEffect, useRef, useState } from "react";
import { COMPANY, EMAIL as STUDIO_EMAIL } from "@/content/site";
import type { Details } from "@/lib/booking-visit";

/** As strict as Acuity's email box: no spaces, commas or semicolons (it would split the address in two). */
const EMAIL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i;
const PAUSE_MS = 800;

/**
 * The Join page's details step: name, phone and email (all required), asked on the site before
 * Acuity's checkout and saved as they are typed (src/lib/join-visit.ts), so the studio has them
 * even if the member never pays. The booking page's own step, in the same look and with the same
 * checks (src/components/details-first.tsx): Acuity's cart then opens with all three filled in,
 * and only asks for "Continue to payment".
 *
 * Under the boxes, the collection notice the Privacy Act asks for where details are collected
 * (Australian Privacy Principle 5): who collects them, why, what happens without them, who they
 * are shared with and where, and how to see or correct them or complain (the Privacy Policy).
 *
 * No <form>, so the ad pixels on the page don't read what is typed here.
 */
export function JoinDetails({
  value, onChange, onSave, onContinue,
}: {
  value: Details;
  onChange: (value: Details) => void;
  /** Called with what is typed so far; calling it again with the same is harmless. */
  onSave: (value: Details) => void;
  /** Called with the details as they go to Acuity: the phone in international form (+61…). */
  onContinue: (value: Details) => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const saveRef = useRef(() => {});
  saveRef.current = () => onSave(value);

  // Saved when they pause…
  useEffect(() => {
    const timer = setTimeout(() => saveRef.current(), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [value]);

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
      onSave(value);
      onContinue({ firstName: value.firstName.trim(), lastName: value.lastName.trim(), email: value.email.trim(), phone: parsePhoneNumber(value.phone.trim(), "AU").number });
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
      <p className="bf__lead">We save these as you type, so we can help if you don&rsquo;t finish joining.</p>
      <div className="bf__fields bf__fields--details">
        {field("firstName", "First name", "text", "given-name")}
        {field("lastName", "Last name", "text", "family-name")}
        {field("phone", "Phone", "tel", "tel")}
        {field("email", "Email", "email", "email")}
      </div>
      {/* The collection notice (Australian Privacy Principle 5): the short of it always in view, the rest on a tap. */}
      <p className="mjoin__notice">
        We use your details to set up your membership and to contact you about it. See our{" "}
        <a href="/privacy-policy" target="_blank" rel="noopener">
          Privacy Policy<span className="sr-only"> (opens in a new tab)</span>
        </a>
        .
      </p>
      <details className="mjoin__more">
        <summary>How we use your details</summary>
        <p>
          StretchFLEX ({COMPANY.name}) collects your name, phone number and email address to set up and manage your membership, and to contact you about it. They are saved as you type: if you
          don&rsquo;t finish joining, we may contact you to help, and we delete them after 12 months. Without them we can&rsquo;t set up a membership.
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
