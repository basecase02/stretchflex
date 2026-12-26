/**
 * A note in this browser that a client is signed in on the member page
 * (/membership/account), so the site's header can show it on every page: their
 * initials, one tap from their bookings (src/components/member-chip.tsx).
 *
 * It is only a hint for the header. The sign-in itself is a cookie that
 * scripts can't read, and the server checks it every time; this note opens
 * nothing. It holds two initials and a first name, no email, phone or code.
 * The member page writes it each time it loads signed in, and takes it away on
 * signing out or when the sign-in has run out, so a stale note only means the
 * header's link opens the member page's "sign in" instead of the bookings.
 */
const KEY = "stretchflex-member";
/** Fired on this page when the note changes (the "storage" event only reaches other tabs). */
export const MARK_EVENT = "stretchflex-member";
/** As long as the sign-in itself (SESSION_DAYS in api/gift/membership.ts). */
const DAYS = 30;

export type Mark = { initials: string; name: string };

/**
 * The Join page leaves the email it was given here, for this tab only, so that signing in to book
 * right after joining starts with it filled in (the member page reads it). Nothing is sent anywhere.
 */
const SIGNIN_EMAIL_KEY = "stretchflex-member-email";
export function giveSignInEmail(email: string) {
  try {
    if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) sessionStorage.setItem(SIGNIN_EMAIL_KEY, email.trim().toLowerCase());
  } catch {}
}
export function givenSignInEmail(): string {
  try {
    return sessionStorage.getItem(SIGNIN_EMAIL_KEY) ?? "";
  } catch {
    return "";
  }
}

const letters = (v: unknown) => [...String(v ?? "").trim()].slice(0, 2).join("").toUpperCase();

export function readMark(): Mark | null {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "null") as { i?: unknown; n?: unknown; until?: unknown } | null;
    if (!kept || !(Number(kept.until) > Date.now())) return null;
    const initials = letters(kept.i);
    return initials ? { initials, name: String(kept.n ?? "").slice(0, 60) } : null;
  } catch {
    return null;
  }
}

/** Signed in (their initials and first name), or null: signed out. */
export function setMark(mark: Mark | null) {
  try {
    if (mark && letters(mark.initials)) localStorage.setItem(KEY, JSON.stringify({ i: letters(mark.initials), n: mark.name.slice(0, 60), until: Date.now() + DAYS * 86_400_000 }));
    else localStorage.removeItem(KEY);
    window.dispatchEvent(new Event(MARK_EVENT));
  } catch {}
}
