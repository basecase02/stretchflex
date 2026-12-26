/**
 * One visit to the Join page, for the studio's Members page (saveJoinVisit in
 * api/gift/membership.ts): which membership, how far it got, and the name, phone
 * and email typed on the way, as the booking page saves them
 * (src/lib/booking-visit.ts). Kept for this tab, so a reload carries on with the
 * same visit and the typed details.
 */
import type { Details } from "@/lib/booking-visit";

/** How far a visit got, numbered as JOIN_STEPS in api/gift/membership.ts. Joined is known from Acuity. */
export const JOIN_STEP = { terms: 1, details: 2, addToCart: 3, cart: 4 } as const;

type Visit = Details & { id: string; plan: string; step: number };

const KEY = "stretchflex-join";
const URL = "/api/gift/membership-visit";
const NONE: Details = { firstName: "", lastName: "", phone: "", email: "" };
let visit: Visit | null = null;
let sent = "";
let last = 0;

/** Never gets in the way of joining: a failure is ignored. */
const post = (body: unknown) => {
  const text = JSON.stringify(body);
  // A beacon still goes when the page is closing; a normal request can be cut off.
  if (navigator.sendBeacon?.(URL, text)) return;
  fetch(URL, { method: "POST", headers: { "content-type": "application/json" }, body: text, keepalive: true }).catch(() => {});
};

const keep = (v: Visit | null) => {
  try {
    if (v) sessionStorage.setItem(KEY, JSON.stringify(v));
    else sessionStorage.removeItem(KEY);
  } catch {}
};

/** This tab's visit for this membership. Another membership is another visit, which starts with the details already typed. */
function current(plan: string): Visit {
  if (visit?.plan === plan) return visit;
  let typed = visit ? { firstName: visit.firstName, lastName: visit.lastName, phone: visit.phone, email: visit.email } : NONE;
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Visit | null;
    if (kept?.id && kept.plan === plan) return (visit = { ...NONE, ...kept });
    if (kept?.id && !visit) typed = { firstName: kept.firstName ?? "", lastName: kept.lastName ?? "", phone: kept.phone ?? "", email: kept.email ?? "" };
  } catch {}
  return (visit = { id: crypto.randomUUID(), plan, step: 0, ...typed });
}

/** What was typed before a reload. */
export const keptJoinDetails = (plan: string): Details => {
  const { firstName, lastName, phone, email } = current(plan);
  return { firstName, lastName, phone, email };
};

/**
 * Saves how far the visit got (only ever forward) and what is typed so far. The whole visit is
 * sent each time, so it doesn't matter if one request is lost or late. Details go only once the
 * visit has reached the details step.
 */
export function saveJoin(plan: string, step: number, details?: Details) {
  const was = current(plan);
  visit = { ...was, ...details, step: Math.max(was.step, step) };
  const text = JSON.stringify(visit);
  if (text === sent) return;
  sent = text;
  keep(visit);
  last = Math.max(last + 1, Date.now());
  const typed = visit.step >= JOIN_STEP.details ? visit : { ...visit, ...NONE };
  post({ ...typed, n: last, device: window.matchMedia("(max-width: 700px)").matches ? "phone" : "computer" });
}

/** It was paid for. `order`: Acuity's order id, or "page". The next join in this tab is a new visit. */
export function finishJoin(plan: string, order: string) {
  const v = current(plan);
  if (!v.step) return;
  post({ id: v.id, joined: /^\d{1,12}$/.test(order) ? order : "page" });
  visit = null;
  sent = "";
  keep(null);
}
