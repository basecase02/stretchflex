/**
 * One visit to the Join page, for the studio's Members page (saveJoinVisit in
 * api/gift/membership.ts): which membership and how far it got. As on the booking
 * page (src/lib/booking-visit.ts), no names: those are typed only in Acuity.
 * Kept for this tab, so a reload carries on with the same visit.
 */

/** How far a visit got, numbered as JOIN_STEPS in api/gift/membership.ts. Joined is known from Acuity. */
export const JOIN_STEP = { terms: 1, addToCart: 2, cart: 3 } as const;

type Visit = { id: string; plan: string; step: number };

const KEY = "stretchflex-join";
const URL = "/api/gift/membership-visit";
let visit: Visit | null = null;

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

/** This tab's visit for this membership; another membership is another visit. */
function current(plan: string): Visit {
  if (visit?.plan === plan) return visit;
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Visit | null;
    if (kept?.id && kept.plan === plan) return (visit = kept);
  } catch {}
  return (visit = { id: crypto.randomUUID(), plan, step: 0 });
}

/** Saves how far the visit got: only ever forward. */
export function saveJoin(plan: string, step: number) {
  const was = current(plan);
  if (step <= was.step) return;
  visit = { ...was, step };
  keep(visit);
  post({ ...visit, device: window.matchMedia("(max-width: 700px)").matches ? "phone" : "computer" });
}

/** It was paid for. `order`: Acuity's order id, or "page". The next join in this tab is a new visit. */
export function finishJoin(plan: string, order: string) {
  const v = current(plan);
  if (!v.step) return;
  post({ id: v.id, joined: /^\d{1,12}$/.test(order) ? order : "page" });
  visit = null;
  keep(null);
}
