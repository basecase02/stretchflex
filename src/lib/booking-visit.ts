/**
 * One visit to the booking page, for the studio's page of unfinished bookings
 * (api/gift/unfinished.ts): which session and time, how far it got, the
 * name, phone and email typed on the way, and the tag of the link they came in
 * by (src/lib/source.ts). Kept for this tab, so a reload carries on with the
 * same visit and the typed details.
 */
import { currentTag } from "@/lib/source";

/** How far a visit got. Booked is known from Acuity's own message. */
export const VISIT_STEP = { time: 1, details: 2, confirm: 3, pay: 4 } as const;

export type Details = { firstName: string; lastName: string; phone: string; email: string };
type Visit = Details & { id: string; session: string; time: string; step: number };

const KEY = "stretchflex-visit";
let visit: Visit | null = null;
let sent = "";
let last = 0;

/** Never gets in the way of booking: a failure is ignored. */
const post = (body: unknown) => {
  const text = JSON.stringify(body);
  // A beacon still goes when the page is closing; a normal request can be cut off.
  if (navigator.sendBeacon?.("/api/gift/booking-details", text)) return;
  fetch("/api/gift/booking-details", { method: "POST", headers: { "content-type": "application/json" }, body: text, keepalive: true }).catch(() => {});
};

function current(): Visit {
  if (visit) return visit;
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Visit | null;
    if (kept?.id) return (visit = kept);
  } catch {}
  return (visit = { id: crypto.randomUUID(), session: "", time: "", step: 0, firstName: "", lastName: "", phone: "", email: "" });
}

/** What was typed before a reload. */
export const keptDetails = (): Details => {
  const { firstName, lastName, phone, email } = current();
  return { firstName, lastName, phone, email };
};

/** Saves where the visit is now. The whole visit is sent each time, so it doesn't matter if one request is lost or late. */
export function saveVisit(now: { step: number; session?: string; time?: string; details?: Details }) {
  const was = current();
  // Only looking at another session's times doesn't replace the one they chose a time for.
  const place = now.step > VISIT_STEP.time || was.step <= VISIT_STEP.time ? { session: now.session ?? was.session, time: now.time ?? was.time } : {};
  visit = { ...was, ...place, ...now.details, step: Math.max(was.step, now.step) };
  const text = JSON.stringify(visit);
  if (text === sent) return;
  sent = text;
  try {
    sessionStorage.setItem(KEY, text);
  } catch {}
  last = Math.max(last + 1, Date.now());
  // The tag goes with every save, so the visit carries it even if the first save was the only one.
  post({ ...visit, ...currentTag(), n: last, device: window.matchMedia("(max-width: 700px)").matches ? "phone" : "computer" });
}

/** It was booked after all. The next booking in this tab is a new visit. */
export function finishVisit(appointment: string) {
  if (!current().step) return;
  post({ id: current().id, booked: appointment });
  visit = null;
  sent = "";
  try {
    sessionStorage.removeItem(KEY);
  } catch {}
}
