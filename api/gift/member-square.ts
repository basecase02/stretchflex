// Memberships whose weekly payment is taken by a Square subscription: new joins, when MEMBER_BILLING=square.
// Until this every membership was a subscription in Acuity (./membership.ts), and Acuity has no API to
// pause or cancel one, so the studio did both by hand. Square has. So for these members:
//
//   Square   takes the card on its own payment page (a payment link for the membership's weekly plan),
//            charges it every week, and is told from here to pause (a hold) or to cancel.
//   Acuity   is the booking system only. Each paid week the member gets a new code there, made under a
//            package that holds that week's sessions and runs out after a week (set on the package in
//            Acuity). No code is made for a week that isn't paid, is on hold or comes after the end, so
//            nothing can be booked then.
//
//   POST /api/gift/membership-checkout   { id, plan, firstName, lastName, phone, email, gender } → { url }
//   POST /api/gift/square-hook           Square's webhooks (signed): a weekly payment, a subscription changed
//   the 10-minute sweep                  payment pages paid for whose buyer never came back to the Join page
//   the morning check                    every one of these members is read from Square again (syncMember)
//
// Square is the only source of what was paid. A webhook only says "look at this member again": what is
// kept comes from reading the subscription and its invoices, so a webhook sent twice, late or never
// changes nothing (the morning check reads them all the same).
//
// Seen with Square itself, in its test mode (27 December 2026): a weekly subscription made today is
// "charged through" the day a week on, which is the day its next payment is taken; a pause and a cancel
// take effect on that day; a pause asked for with its own start-again day is booked on exactly the days
// asked. Its test mode can't pay a payment page for a plan (it makes no subscription), so what a paid
// page leaves behind is still to prove with a real payment: see the notes marked "To prove".
import { createHash, createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { MEMBER_PAGE, PLANS, factsOf, type Plan } from "../../src/content/memberships";
import { BOOKABLE } from "../../src/content/site";
import * as M from "./membership";
import * as Store from "./member-store";
import type { Checkout, Member } from "./member-store";
import { acuity, square, squareLocation } from "./in-time";
import { dropLock, param, takeLock } from "./services";

type Result = M.Result;

/* ───────────────────────────── settings ───────────────────────────── */

const settings = (name: string): Record<string, unknown> => {
  try {
    const v = JSON.parse(process.env[name] || "{}");
    return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};
/** New memberships are paid on Square. Anything else: the Join page pays in Acuity, as before. */
export const squareOn = () => process.env.MEMBER_BILLING === "square";
/**
 * The membership as Square's payment page names it, with its minimum term ("3-month minimum", the
 * words of the membership page). Square's page has small print of its own under this ("You may cancel
 * at any time") and no notion of a minimum term, so the name is where its page can say it.
 */
export const squareNameOf = (plan: Plan) => `StretchFLEX ${plan.name} membership, weekly, ${plan.facts.find((fact) => /minimum/i.test(fact)) ?? `${plan.weeks}-week minimum`}`;

/** A membership's weekly plan in Square (SQUARE_MEMBER_PLANS: { "revive": "<plan variation id>", … }). */
const variationOf = (plan: Plan) => String(settings("SQUARE_MEMBER_PLANS")[plan.slug] ?? "");
/** The package in Acuity a week's code is made under (MEMBER_WEEK_PRODUCTS: { "revive": 123, … }): that week's sessions, running out after a week. */
export const weekProductOf = (plan: Plan) => Number(settings("MEMBER_WEEK_PRODUCTS")[plan.slug]) || 0;
/** The membership a weekly code's package belongs to. */
export const planOfWeekProduct = (product: number) => (product > 0 ? PLANS.find((p) => weekProductOf(p) === product) : undefined);

/** A hold is whole weeks here: Square pauses by billing cycles, a week each. (The terms allow up to 30 days.) */
export const HOLD_WEEKS = [7, 14, 21, 28];
const VISIT = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const CHECKOUT_DAYS = 14;
const MINUTE = 60_000;

/* ───────────────────────────── Square, as it is read here ───────────────────────────── */

type Action = { id?: string; type?: string; effective_date?: string };
type Sub = { id: string; status?: string; customer_id?: string; plan_variation_id?: string; start_date?: string; charged_through_date?: string; canceled_date?: string; invoice_ids?: string[]; created_at?: string; actions?: Action[]; order_template_id?: string; phases?: { order_template_id?: string }[] };
type Invoice = { id?: string; status?: string; subscription_id?: string; payment_requests?: { due_date?: string }[]; sale_or_service_date?: string; scheduled_at?: string; created_at?: string };

const isDay = (v: unknown): v is string => /^\d{4}-\d{2}-\d{2}$/.test(String(v ?? ""));
/** Over for good in Square. */
const ENDED = /^(CANCELED|DEACTIVATED|COMPLETED)$/;
const readSub = async (id: string) => (await square(`subscriptions/${encodeURIComponent(id)}?include=actions`)).subscription as Sub | undefined;
const readInvoice = async (id: string) => (await square(`invoices/${encodeURIComponent(id)}`)).invoice as Invoice | undefined;
/**
 * A day Square gives for a weekly subscription (how far it has charged, when it ends), as the day a
 * payment falls on. Seen with Square itself (its test mode, 27 December 2026): a week that began on the
 * 27th is "charged through" 3 January, the day the next payment is taken (the day its payment page names
 * too), and a pause or a cancel takes effect on that same day. Square's documents describe that day as
 * the last one of the paid week instead: were it ever that (a day short of whole weeks from the start),
 * the payment falls on the day after.
 */
const payDayIn = (sub: Pick<Sub, "start_date"> | undefined, day: unknown) => {
  if (!isDay(day)) return "";
  const gap = isDay(sub?.start_date) ? Math.round((M.dayStart(day) - M.dayStart(sub.start_date)) / M.DAY) : 0;
  return gap > 0 && gap % 7 === 6 ? M.addDays(day, 1) : day;
};
/**
 * The orders a subscription's weekly charge is copied from. One begun on a payment page keeps that
 * page's own order here (reported from live accounts in Square's developer forum; to prove with a real
 * payment). One made any other way has none.
 */
const templatesOf = (s: Sub) => [s.order_template_id, ...(s.phases ?? []).map((p) => p?.order_template_id)].filter((v): v is string => typeof v === "string" && v !== "");
/** Every subscription Square has at the studio's location (it lists the oldest first, 200 at a time: seen in its test mode), or only some customers'. */
async function subsOf(customers?: string[]): Promise<{ subs: Sub[]; all: boolean }> {
  const location = await squareLocation();
  const subs: Sub[] = [];
  let cursor = "";
  for (let page = 0; page < 20; page++) {
    const r = await square("subscriptions/search", { limit: 200, ...(cursor ? { cursor } : {}), query: { filter: { ...(customers ? { customer_ids: customers } : {}), location_ids: [location] } } });
    subs.push(...((r.subscriptions ?? []) as Sub[]));
    cursor = String(r.cursor ?? "");
    if (!cursor) break;
  }
  return { subs, all: !cursor };
}
/** Whether Square shows a payment made on a subscription: one of its newest invoices is paid. */
async function invoicePaid(sub: Sub) {
  for (const id of (sub.invoice_ids ?? []).slice(0, 3)) if (String((await readInvoice(id))?.status ?? "") === "PAID") return true;
  return false;
}
/** The day an invoice's payment was due (the first day of the week it pays for), as a Perth date. */
const dueDay = (inv?: Invoice) => {
  const due = inv?.payment_requests?.[0]?.due_date ?? inv?.sale_or_service_date;
  if (isDay(due)) return due;
  const at = Date.parse(String(inv?.scheduled_at ?? inv?.created_at ?? ""));
  return Number.isFinite(at) ? M.perthDay(at) : "";
};
/** As ./services.ts squareOrderPaid, on an order already read. */
const orderPaid = (order?: Record<string, any>) => Boolean(order) && (order!.tenders?.length ?? 0) > 0 && (order!.net_amount_due_money?.amount ?? 0) === 0 && order!.state !== "CANCELED";
const iso = (ms: number) => new Date(ms).toISOString();
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
/** The day the week paid for ends ("" if not known): the next payment is due then, unless a hold puts it off. */
const payDayOf = (expiration: string) => M.payDay({ expiration });
/** The day the next payment is due: the end of the paid week, or the day payments start again after a hold over that day. */
const nextDue = (m: Pick<Member, "expiration" | "holdFrom" | "holdResume">) => {
  const due = payDayOf(m.expiration);
  return due && m.holdFrom && m.holdResume && due >= m.holdFrom && due < m.holdResume ? m.holdResume : due;
};

/* ───────────────────────────── one at a time ───────────────────────────── */

/**
 * A turn: kept for five and a half minutes at most, longer than a run can live (300 seconds), so a slow run is never
 * overtaken and one that died gives it back; and waited for 8 seconds (Square waits 10 for a webhook's answer).
 * In one place so that the tests can shorten both.
 */
export const TURN = { seconds: 330, waitMs: 8_000 };
/** The member is another run's just now, and this run's work can wait for the next look. */
class Kept extends Error {}
/**
 * One run at a time for one member. Square sends several webhooks for one payment within a second, and
 * the Join page, the sweep or the member's own page can be at the same member in that moment. Side by
 * side, each read the member as they were, so each made a code in Acuity for the same week and sent the
 * same email. Now the second waits for the first, and whoever's turn it is reads the member again before
 * doing anything (that is for the work given here to do).
 *
 * The turn not had within a few seconds (the run that has it is slow: Acuity or Square is):
 *
 *   "go ahead"   what a member asked for on their own page (a cancel, a hold) is done anyway, as it was
 *                before this. Never a reason to fail them.
 *   "leave it"   a look that comes round again (a webhook, the sweep, the morning check, a join's code and
 *                emails) leaves the member to the run that has them: beside it, it would make the same code
 *                and send the same email a second time. Square sends a webhook again when it is told so, and
 *                the sweep reads a member whose payment is due at every run.
 *
 * If the lock itself can't be asked (its table), the work is done without it, either way.
 */
async function inTurn<T>(id: string, work: () => Promise<T>, without: "go ahead" | "leave it" = "go ahead"): Promise<T> {
  const name = `member-${id}`;
  const until = Date.now() + TURN.waitMs;
  let mine = false, asked = true, took = 0;
  try {
    // (Counted from before the ask, as the lock itself is.)
    while (((took = Date.now()), !(mine = await takeLock(name, TURN.seconds))) && Date.now() < until) await new Promise((done) => setTimeout(done, 150 + Math.random() * 150));
  } catch (e) {
    asked = false;
    console.warn("member square: the turn couldn't be asked for, so this run went ahead without it", id, String((e as Error)?.message ?? e));
  }
  if (!mine && asked) {
    if (without === "leave it") throw new Kept(`member ${id} is another run's just now`);
    console.warn("member square: another run kept this member too long, so this one went ahead beside it", id);
  }
  try {
    return await work();
  } finally {
    // Given back only while it is still this run's: kept past its time it has run out, and may be the next run's by now.
    if (mine && Date.now() - took < (TURN.seconds - 5) * 1000) await dropLock(name);
  }
}

/* ───────────────────────────── the payment page ───────────────────────────── */

/**
 * The Join page, with the details typed and the terms agreed: Square's own payment page for this
 * membership's weekly plan. Paying there saves the card with Square, starts the subscription and takes
 * the first week. The card never comes here. Asked again with the same details, the same page is given.
 * Square off (or no weekly plan set for this membership): { billing: "acuity" }, and the page pays in Acuity.
 */
export async function startCheckout(raw: string, now = Date.now()): Promise<Result> {
  const input = M.readJson(raw);
  const plan = PLANS.find((p) => p.slug === input.plan);
  const visit = String(input.id ?? "");
  if (!plan || !VISIT.test(visit)) return M.bad(400, "Bad request");
  const variation = variationOf(plan);
  if (!squareOn() || !variation || !weekProductOf(plan)) return M.ok({ billing: "acuity" });

  const firstName = M.text(input.firstName, 60), lastName = M.text(input.lastName, 60);
  const email = M.lower(input.email), phone = M.text(input.phone, 30);
  if (!firstName || !lastName) return M.bad(400, "Please add your first and last name.");
  if (!M.EMAIL.test(email)) return M.bad(400, "Check your email address.");
  if (phone.replace(/\D/g, "").length < 8) return M.bad(400, "Check your phone number.");
  const gender = M.isGender(input.gender) ? input.gender : "";

  const had = await Store.getRow<Checkout>(`q#${visit}`);
  // Paid already (a second tap after coming back): nothing more to pay.
  if (had?.member) return M.ok({ paid: true });
  const key = hash([visit, plan.slug, variation, firstName, lastName, email, phone].join("|")).slice(0, 40);
  // Asked for a page again in the same visit (the Join page offers that when a payment is slow to show): Square is
  // asked first what it has for the pages this visit was given. One that is paid for, or that a weekly membership
  // has begun on, is never followed by another page to pay. (If Square can't be asked, it goes on as before.)
  if (had?.kind === "checkout") {
    const run: Run = {};
    const theirs = await settle(had, now, run).catch((e) => void console.warn("member square: Square couldn't be asked whether this visit has paid", String((e as Error)?.message ?? e)));
    if (theirs || run.begun) return M.ok({ paid: true });
  }
  if (had?.kind === "checkout" && had.key === key && had.url) return M.ok({ url: had.url });
  // Each page of a visit is asked for under a key of its own. Square answers a key it has seen with the page it
  // made then, even one since taken down (seen in its test mode, 28 December 2026: that page answered 404), so
  // changing the details and changing them back would open a page that is gone.
  const round = had?.kind === "checkout" ? Number(had.made) || 1 : 0;
  const ask = round ? `${key}-${round}` : key;

  const location = await squareLocation();
  // Square finds or makes its customer by the phone number, and wants it as +61…; one it won't take is left for the buyer to type there.
  // The name, phone and email go with it, so Square's page opens with them filled in and asks only for the card
  // (seen on Square's own page, 27 December 2026: the name boxes are filled from buyer_address).
  // Paid, Square sends its page to /membership-paid (public/membership-paid.html), which hands over to the Join page.
  const body = (as: string, withPhone: boolean) => ({
    idempotency_key: withPhone ? as : `${as}-p`,
    quick_pay: { name: squareNameOf(plan), price_money: { amount: Math.round(plan.weekly * 100), currency: "AUD" }, location_id: location },
    checkout_options: { subscription_plan_id: variation, redirect_url: `${M.SITE()}/membership-paid?plan=${plan.slug}&paid=${visit}`, ask_for_shipping_address: false, merchant_support_email: M.STUDIO },
    pre_populated_data: { buyer_email: email, ...(withPhone ? { buyer_phone_number: phone } : {}), buyer_address: { first_name: firstName, last_name: lastName } },
    payment_note: `StretchFLEX ${plan.name} membership`,
  });
  // Square checks the email address itself and refuses one it can't write to (seen with a made-up domain): theirs to put right, before they pay.
  const badEmail = (e: unknown) => /invalid email/i.test(String((e as Error)?.message));
  const make = async (as: string): Promise<Record<string, any> | "bad email" | undefined> => {
    try {
      return (await square("online-checkout/payment-links", body(as, /^\+\d{8,15}$/.test(phone)))).payment_link;
    } catch (e) {
      if (badEmail(e)) return "bad email";
      if (!/^\+\d{8,15}$/.test(phone)) throw e;
      console.warn("member square: payment page without the phone number", String((e as Error).message));
      try {
        return (await square("online-checkout/payment-links", body(as, false))).payment_link;
      } catch (again) {
        if (badEmail(again)) return "bad email";
        throw again;
      }
    }
  };
  let link = await make(ask);
  // Nothing is kept of this visit any more (14 days), and Square answered its key with the page of then: taken down
  // before it was forgotten here (see oldPages). A page of today is asked for, and that one's order is looked at too.
  let ofThen = "";
  if (!had && link && link !== "bad email" && Date.parse(String(link.created_at ?? "")) < now - M.DAY) {
    ofThen = String(link.order_id ?? "");
    link = await make(`${key}-${M.perthDay(now)}`);
  }
  if (link === "bad email") return M.bad(400, "Check your email address.");
  if (!link?.url || !link.order_id) throw new Error("Square made no payment page");
  // The details changed since this visit's last payment page: that page is taken down so it can't be paid as
  // well, and its order is still looked at, in case it was paid in another tab first.
  const before = had?.kind === "checkout" && had.orderId && had.orderId !== String(link.order_id) ? had : undefined;
  if (before?.linkId && before.linkId !== String(link.id ?? ""))
    await square(`online-checkout/payment-links/${encodeURIComponent(before.linkId)}`, undefined, "DELETE").catch((e) => console.warn("member square: an earlier payment page wasn't taken down", String((e as Error).message)));
  const row: Checkout = {
    id: `q#${visit}`,
    kind: "checkout",
    plan: plan.slug,
    variation,
    linkId: String(link.id ?? ""),
    orderId: String(link.order_id),
    ...(before ? { orders: [before.orderId, ...(before.orders ?? [])].slice(0, 5) } : ofThen && ofThen !== String(link.order_id) ? { orders: [ofThen] } : {}),
    // The page itself (long_url), not the short link that hops to it: the Join page shows it in a frame, and the
    // short link's hop says it may not be framed.
    url: String(link.long_url || link.url),
    key,
    made: round + 1,
    firstName,
    lastName,
    email,
    phone,
    ...(gender ? { gender } : {}),
    // When the visit first went to pay: a subscription older than this is never this visit's.
    at: before?.at ?? iso(now),
    expires: M.seconds() + CHECKOUT_DAYS * 86_400,
  };
  await Store.putRow(row);
  return M.ok({ url: row.url });
}

/**
 * Square's customer behind a visit's payment pages: the one on a page's order or on its payment. Only if Square
 * names none there: whoever it has under the email typed on the Join page and, for a page that is paid for, under
 * the phone number typed there. Never by the phone number for a page nobody has paid: anyone can type someone
 * else's number, and a visit that paid nothing would then be handed that person's new membership, with its own
 * name and email on it (and so their sessions, and the pause and cancel of their payments).
 */
async function customersOf(q: Checkout, orders: Record<string, any>[], paid: boolean): Promise<string[]> {
  const ids = new Set<string>();
  const add = (v: unknown) => void (typeof v === "string" && v && ids.add(v));
  for (const order of orders) {
    add(order.customer_id);
    for (const t of order.tenders ?? []) add(t.customer_id);
  }
  for (const t of ids.size ? [] : orders.flatMap((o) => o.tenders ?? [])) {
    const id = String(t.payment_id ?? t.id ?? "");
    if (id) add((await square(`payments/${encodeURIComponent(id)}`).catch(() => ({}) as Record<string, any>)).payment?.customer_id);
  }
  if (!ids.size) {
    const by = async (filter: Record<string, unknown>) => {
      for (const c of (await square("customers/search", { limit: 10, query: { filter } })).customers ?? []) add(c.id);
    };
    await by({ email_address: { exact: q.email } });
    if (paid && /^\+\d{8,15}$/.test(q.phone)) await by({ phone_number: { exact: q.phone } });
  }
  return [...ids];
}

/** 12 digits made from a Square id: a member's own id here is "m#" and digits (as an Acuity code's id is, for the others). */
const numberOf = (id: string) => String((parseInt(hash(id).slice(0, 12), 16) % 900_000_000_000) + 100_000_000_000);

type Joining = Member & { told?: boolean; welcomed?: boolean; firstPaid?: string };

/**
 * What one run has read from Square already: a run that looks at many payment pages asks for the subscriptions once.
 * `begun`: what the last page looked at showed. It is paid for, or a weekly membership has begun on it (which
 * can be a moment before its first payment shows): someone paid there, member yet or not.
 * `ownOnly`: a page is only ever joined for what was paid on it, not for a membership the same person has from
 * another visit. For the morning's look at old pages (see oldPages), which takes the unpaid ones down.
 */
type Run = { subs?: { subs: Sub[]; all: boolean }; begun?: boolean; ownOnly?: boolean };

/**
 * A payment page that has been paid becomes a member, once, however often it is asked: the page
 * asking as the buyer comes back, the sweep, a webhook. Two things have to be there in Square, the
 * subscription the page began and a payment for its first week:
 *
 *   the subscription   the one that keeps one of this visit's own payment pages as its order (the
 *                      order each week is charged from). Only if Square names no page on it: the
 *                      newest one on this plan, made since the visit went to pay, under the customer
 *                      Square has for the page (or for the email or the phone typed on the Join page).
 *   the payment        the page's own order paid in full, or an invoice of that subscription paid.
 *
 * null: not paid yet, or Square hasn't made the subscription yet (it follows the payment by a moment).
 *
 * To prove with a real payment: which of these the real Square shows. Its developer forum reports, from
 * live accounts, the first week charged on the subscription's own invoice and the page's order kept on
 * the subscription; its test mode pays the page's order and makes no subscription. Both are read here,
 * and what was found is written to the log at each join.
 */
async function settle(q: Checkout, now = Date.now(), run: Run = {}): Promise<Joining | null> {
  run.begun = false;
  if (q.member) return Store.getRow<Joining>(q.member);
  const plan = PLANS.find((p) => p.slug === q.plan);
  if (!plan) return null;
  // This visit's payment pages: the one it has now, and any it had before its details were changed.
  const pages = [q.orderId, ...(q.orders ?? [])];
  const everyone = await Store.allMembers();
  let m = everyone.find((x) => x.billing === "square" && pages.includes(String(x.squareOrder))) as Joining | undefined;
  if (!m) {
    const orders: Record<string, any>[] = [];
    for (const id of pages) {
      const o = (await square(`orders/${encodeURIComponent(id)}`)).order as Record<string, any> | undefined;
      if (o) orders.push(o);
    }
    const paid = orders.find(orderPaid);
    const paidAt = Date.parse(q.paidAt || "") || now;
    if (paid && !q.paidAt) await Store.updateRow(q.id, { paidAt: iso(now) });

    const owner = new Map(everyone.filter((x) => x.subId).map((x) => [String(x.subId), x]));
    const began = Date.parse(q.at) - 10 * MINUTE;
    // On this membership's plan, still running, and not older than the visit's first payment page.
    const since = (s: Sub) => s.plan_variation_id === q.variation && !ENDED.test(String(s.status ?? "")) && !(Date.parse(String(s.created_at ?? "")) < began);
    const newestFirst = (a: Sub, b: Sub) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? ""));
    run.subs ??= await subsOf();
    const recent = run.subs.subs.filter(since).sort(newestFirst);
    let sub = recent.find((s) => templatesOf(s).some((t) => pages.includes(t)));
    let by = "the page's order, kept on the subscription";
    // Square names no page on it. (One that names another visit's page is that visit's, and is never taken here.)
    if (!sub && (paid || !run.subs.all || recent.some((s) => !templatesOf(s).length))) {
      const customers = await customersOf(q, paid ? [paid] : orders, Boolean(paid));
      const theirs = !customers.length ? [] : (run.subs.all ? recent : (await subsOf(customers)).subs.filter(since).sort(newestFirst)).filter((s) => customers.includes(String(s.customer_id ?? "")) && !templatesOf(s).length);
      // Nobody's yet. Or, with nothing paid on this visit's own page, the one this same person became a member with
      // a moment ago (they paid in another tab): this visit is that membership's too, and has nothing more to pay.
      sub = theirs.find((s) => !owner.has(s.id)) ?? (paid || run.ownOnly ? undefined : theirs.find((s) => owner.get(s.id)?.email === q.email));
      by = "the customer";
      // Nothing here shows a payment, and Square has nobody under the email typed. If a membership begun since then, and
      // with no member, is under the phone number typed, it may be theirs (Square knew them by another email). It is
      // never handed over on a number anyone can type: someone has to look (said once).
      if (!sub && !paid && !customers.length && !q.phoneTold && /^\+\d{8,15}$/.test(q.phone)) {
        const lone = recent.filter((s) => !owner.has(s.id) && !templatesOf(s).length && Date.parse(String(s.created_at ?? "")) < now - 10 * MINUTE);
        const known = lone.length ? new Set(((await square("customers/search", { limit: 10, query: { filter: { phone_number: { exact: q.phone } } } })).customers ?? []).map((c: { id?: string }) => c.id)) : null;
        const maybe = known && lone.find((s) => known.has(s.customer_id));
        if (maybe) {
          await Store.updateRow(q.id, { phoneTold: true });
          console.error("member square: a membership in Square may be this visit's (the phone number is the same, the email isn't)", q.id, maybe.id);
        }
      }
    }
    const theirOwn = sub ? (owner.get(sub.id) as Joining | undefined) : undefined;
    if (theirOwn) m = theirOwn;
    else {
      run.begun = Boolean(paid || sub);
      // The subscription is there and its first week isn't paid yet: Square charges the card a moment after making it.
      if (sub && !paid && !(await invoicePaid(sub))) sub = undefined;
      if (!sub) {
        // Paid on the page's own order, and still no subscription ten minutes on: someone has to look (said once).
        if (paid && !q.warned && now - paidAt > 10 * MINUTE) {
          await Store.updateRow(q.id, { warned: true });
          console.error("member square: a membership was paid for on Square and no subscription was found", q.id, String(paid.id ?? ""));
        }
        return null;
      }

      const order = paid ?? orders.find((o) => templatesOf(sub!).includes(String(o.id))) ?? orders[0];
      const joined = Math.min(now, Date.parse(String(sub.created_at ?? "")) || now);
      // Paid until the day the next payment is due: the day Square has charged through (a week from the start, until it says).
      const next = payDayIn(sub, sub.charged_through_date) || M.addDays(isDay(sub.start_date) ? sub.start_date : M.perthDay(joined), 7);
      const total = Number(order?.total_money?.amount);
      const row: Joining = {
        id: `m#${numberOf(sub.id)}`,
        kind: "member",
        billing: "square",
        subId: sub.id,
        customerId: String(sub.customer_id ?? ""),
        squareOrder: String(order?.id ?? q.orderId),
        // Whatever Square has invoiced by now is the first week's payment: counted as the one made today.
        invoices: (sub.invoice_ids ?? []).slice(0, 40),
        certId: 0,
        orderId: 0,
        product: weekProductOf(plan),
        plan: plan.slug,
        firstName: q.firstName,
        lastName: q.lastName,
        email: q.email,
        phone: q.phone,
        ...(M.isGender(q.gender) ? { gender: q.gender } : {}),
        joinedAt: iso(joined),
        minimumEnd: M.perthDay(joined + plan.weeks * M.WEEK),
        weeks: plan.weeks,
        weeksPaid: 1,
        expiration: `${next} 23:59`,
        status: "active",
        updatedAt: iso(now),
        told: false,
        welcomed: false,
        firstPaid: M.money(Number.isFinite(total) && total > 0 ? total / 100 : plan.weekly),
      };
      const made = await Store.putNew(row);
      m = made ? row : ((await Store.getRow<Joining>(row.id)) ?? undefined);
      if (!m || m.subId !== sub.id) throw new Error(`member square: ${row.id} is another membership's`);
      // For the record (no names): how Square showed this join, the first time it is made.
      if (made)
        console.log(
          "member square: joined",
          row.id,
          JSON.stringify({ by, paid: paid ? "on the page's order" : "on the subscription's invoice", order: order ? { state: order.state, version: order.version, tenders: (order.tenders ?? []).length, fulfillments: (order.fulfillments ?? []).length, customer: Boolean(order.customer_id) } : null, pages: templatesOf(sub).length, invoices: (sub.invoice_ids ?? []).length, start: sub.start_date, through: sub.charged_through_date }),
        );
    }
  }
  await Store.updateRow(q.id, { member: m.id });
  await Store.joinedVisit(`j#${q.id.slice(2)}`, "page", iso(now)).catch(() => {});
  // Their code and the two emails: each once. One that fails now is done by the sweep.
  await finishJoin(m, now).catch((e) => console.error("member square: joining", m!.id, e));
  return m;
}

/**
 * A new member's first code, their welcome and the studio's email: each once, in that order. In turn (the
 * Join page asking and Square's webhooks arrive together at a join), and from the member as they are by
 * then: what an earlier run made or sent is seen, and not done again.
 */
async function finishJoin(m: Joining, now = Date.now()): Promise<boolean> {
  try {
    await inTurn(
      m.id,
      async () => {
        Object.assign(m, await Store.getRow<Joining>(m.id));
        await finishNow(m, now);
      },
      "leave it",
    );
    return true;
  } catch (e) {
    if (!(e instanceof Kept)) throw e;
    // Another run is at this join's code and emails right now. What it leaves undone, the sweep does.
    console.warn("member square: a join is being finished by another run, so this one left it", m.id);
    return false;
  }
}

async function finishNow(m: Joining, now: number) {
  const plan = M.planOf(m);
  if (!plan) return;
  if (!m.codeFor) {
    try {
      const coded = await newCode(m);
      await Store.updateRow(m.id, coded);
      Object.assign(m, coded);
    } catch (e) {
      // They have paid and are a member: the welcome still goes, and the code is made at the next look.
      console.error("member square: code", m.id, e);
    }
  }
  const hasEmail = M.EMAIL.test(m.email);
  if (!m.welcomed) {
    if (hasEmail) await welcome(m, plan);
    await Store.updateRow(m.id, { welcomed: true });
    m.welcomed = true;
  }
  if (!m.told) {
    const again = (await Store.allMembers()).filter((x) => x.id !== m.id && x.email === m.email && M.isLive(x));
    const name = M.nameOf(m);
    await M.tellStudio(
      `New member: ${plan.name}, ${name || m.email}`,
      {
        title: `New ${plan.name} member`,
        intro: `${
          again.length
            ? `${name || "Someone"} has joined ${plan.name}. They are already a member (${again.map((x) => M.planOf(x)?.name ?? x.plan).join(", ")}), so check they meant to join twice.`
            : `${name || "Someone"} has joined ${plan.name} online${m.firstPaid ? ` and paid ${m.firstPaid} today` : ""}.`
        } ${hasEmail ? "We’ve emailed them how the membership works." : "There’s no email for them, so please tell them how to book yourself."}`,
        rows: M.memberRows(m),
        after: ["Square bills them every week until the membership is cancelled. Their sessions reset each week."],
        buttons: [[`${M.SITE()}/api/gift/unfinished/members`, "See your members"]],
      },
      m.email,
    );
    await Store.updateRow(m.id, { told: true, updatedAt: iso(now) });
    m.told = true;
  }
}

/** The welcome: as ./membership.ts sends it, without a code to keep (these members' codes change every week, and booking on their member page needs none). */
async function welcome(m: Joining, plan: Plan) {
  const until = M.acuityTime(m.expiration);
  const each = plan.sessions.map((x) => `${x.each} × ${BOOKABLE.find((b) => b.id === x.id)?.name ?? x.id}`).join(", ");
  const book = plan.sessions[0] ? `${MEMBER_PAGE}?book=${plan.sessions[0].id}` : MEMBER_PAGE;
  await M.tellMember(m.email, `Welcome to StretchFLEX ${plan.name}`, {
    title: m.firstName ? `Welcome to ${plan.name}, ${m.firstName}.` : `Welcome to ${plan.name}.`,
    intro: `Your ${plan.name} membership has started. To book, sign in to your member page with this email and pick a time: nothing more to pay and no code to type.`,
    rows: [
      ["Membership", `${plan.name}, ${plan.price} a week`],
      ["Each week", each],
      ["Paid today", m.firstPaid ?? ""],
      ["Next payment", Number.isFinite(until) ? M.longDay(until) : ""],
      ["Minimum term", `${plan.term}: ${m.weeks} weekly payments`],
    ],
    buttons: [
      [`${M.SITE()}${book}`, "Book a session"],
      [`${M.SITE()}${MEMBER_PAGE}`, "Member log in"],
    ],
    facts: factsOf(plan),
    after: [
      "Your membership is for you only and can’t be shared.",
      "The full details are in the Membership Terms and Conditions: stretchflex.au/membership-terms. Questions? Call us on 0432 569 077 or email info@stretchflex.au.",
    ],
  });
}

const looked = new Map<string, number>();
/**
 * The Join page, back from Square, asking whether this visit's membership is paid. Only this visit's own
 * payment page answers yes. Square is asked at most every few seconds for one visit.
 */
export async function paidOnSquare(planSlug: string, visit: string): Promise<boolean> {
  const q = await Store.getRow<Checkout>(`q#${visit}`);
  if (!q || q.kind !== "checkout" || q.plan !== planSlug) return false;
  if (q.member) return true;
  if (Date.now() - (looked.get(visit) ?? 0) < 2500) return false;
  if (looked.size > 500) looked.clear();
  looked.set(visit, Date.now());
  try {
    return Boolean(await settle(q));
  } catch (e) {
    console.error("member square: paid?", visit, e);
    return false;
  }
}

/** Whether a visit to the Join page went as far as Square's payment page (for the studio's "didn't finish joining" email). */
export const wentToSquare = async (visit: string) => squareOn() && Boolean(await Store.getRow(`q#${visit}`).catch(() => null));

/** In another order each time: a run that is out of time before the end doesn't leave the same ones every time. */
const mixed = <T>(list: T[]): T[] => list.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);

/**
 * The 10-minute sweep: payment pages that were paid for whose buyer never came back to the Join page
 * (closed the tab on Square's "thank you"), new members whose code or emails didn't go at the time, and
 * members whose weekly payment is due. A page opened and left is looked at every run for two hours, then
 * hourly for two days.
 */
export async function settleCheckouts(now = Date.now()): Promise<{ joined: number; finished: number; read: number }> {
  const out = { joined: 0, finished: 0, read: 0 };
  if (!squareOn()) return out;
  const hourly = Math.floor(now / (10 * MINUTE)) % 6 === 0;
  const run: Run = {};
  const began = Date.now();
  for (const q of mixed(await Store.allCheckouts())) {
    const age = now - Date.parse(q.at);
    if (q.member || !(age < 2 * M.DAY) || (age > 2 * 60 * MINUTE && !hourly)) continue;
    // Far more pages than people join with (somebody is making them): the rest wait for the next run, so the
    // members whose weekly payment is due, below, are always read.
    if (Date.now() - began > 2 * MINUTE) {
      console.warn("member square: the sweep stopped looking at payment pages after two minutes");
      break;
    }
    try {
      if (await settle(q, now, run)) out.joined++;
    } catch (e) {
      console.error("member square: sweep", q.id, e);
    }
  }
  const today = M.perthDay(now);
  for (const m of (await Store.allMembers()) as Joining[]) {
    if (m.billing !== "square" || m.status === "cancelled") continue;
    if (!m.welcomed || !m.told) {
      try {
        if (await finishJoin(m, now)) out.finished++;
      } catch (e) {
        console.error("member square: joining", m.id, e);
      }
    }
    // A payment due today, or one that wasn't made (for two weeks after): read from Square every half hour, so the
    // week's code follows its payment even if Square's webhook never arrives. Not during a hold: nothing is due then.
    const due = nextDue(m);
    const recent = m.status !== "stopped" || now - Date.parse(m.stoppedAt || "") < 14 * M.DAY;
    const dueNow = Boolean(due) && due <= today && recent && !(now - Date.parse(m.checkedAt || "") < 25 * MINUTE);
    // A paid week whose code couldn't be made at the time (Acuity didn't answer): tried again at every run.
    const noCode = M.isLive(m) && payDayOf(m.expiration) >= today && m.codeFor !== m.expiration;
    if (!dueNow && !noCode) continue;
    try {
      if (await syncMember(m, now)) out.read++;
    } catch (e) {
      console.error("member square: sweep member", m.id, e);
    }
  }
  return out;
}

/* ───────────────────────────── the week's code in Acuity ───────────────────────────── */

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/**
 * A new code in Acuity for the week now paid for (`expiration`: the day the next payment is due). It is
 * made under the membership's weekly package, so it holds that week's sessions and runs out when the
 * package says (a week). Only its id in Acuity is kept here, never the code, as for every member.
 *
 * Seen with Acuity itself (27 December 2026, a test code under the Revive weekly package, then deleted):
 * a code made this way holds the package's sessions and ends 7 days on, and Acuity takes our own letters.
 */
async function newCode(m: Member): Promise<Pick<Member, "certId" | "codeFor"> & { certIds: number[] }> {
  const plan = M.planOf(m);
  const product = m.product || (plan ? weekProductOf(plan) : 0);
  if (!product) throw new Error("no weekly package set in Acuity for this membership");
  const code = "SF" + Array.from({ length: 10 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
  const made = (await acuity("certificates", { method: "POST", body: { productID: product, certificate: code, email: m.email } })) as { id?: number; expiration?: string | null };
  if (!made?.id) throw new Error("Acuity made no code");
  if (!made.expiration) console.warn("member square: this week's code has no end date in Acuity: its package should run out after 7 days", product);
  // Earlier weeks' codes stay known by their ids, so a booking made with one is still seen as the member's.
  const before = [...(m.certIds ?? []), ...(m.certId ? [m.certId] : [])].slice(-12);
  return { certId: Number(made.id), codeFor: m.expiration, certIds: before };
}

/* ───────────────────────────── reading a member from Square ───────────────────────────── */

type Counts = { renewed: number; stopped: number; ended: number; back: number; reminded: number; errors: number };

/**
 * One member, as Square has them now: weekly payments made since the last look (each paid invoice is
 * one), a new code for a week newly paid, a payment that didn't go through, an ending, and what was
 * promised and is now due (the cancel after the last payment of the minimum term; the note that a hold
 * is ending). Run by the morning check for every member and by a webhook for one.
 * false: another run had the member the whole time this one waited, so nothing was read (see inTurn).
 */
export async function syncMember(m: Member, now = Date.now(), found?: Counts): Promise<boolean> {
  if (m.billing !== "square" || !m.subId) return true;
  // In turn, and from the member as they are by then: an earlier run may just have counted this payment and made its code.
  try {
    await inTurn(
      m.id,
      async () => {
        const row = await Store.getRow<Member>(m.id);
        if (row?.billing === "square" && row.subId) await syncNow(row, now, found);
      },
      "leave it",
    );
    return true;
  } catch (e) {
    if (!(e instanceof Kept)) throw e;
    // false: not read this time. Another run is reading them right now, and is slow at it.
    console.warn("member square: a member is being read by another run, so this one left them", m.id);
    return false;
  }
}

async function syncNow(m: Member, now: number, found?: Counts): Promise<void> {
  if (!m.subId) return;
  const sub = await readSub(m.subId);
  if (!sub?.id) throw new Error(`Square subscription ${m.subId} not found`);
  const today = M.perthDay(now);
  const fields: Record<string, unknown> = { checkedAt: iso(now) };
  const joinedDay = M.perthDay(Date.parse(m.joinedAt));

  // Payments: each paid invoice not counted yet is a week. The eight newest are looked at, oldest first.
  const seen = new Set(m.invoices ?? []);
  let paid = 0, expiration = m.expiration, chargedOnHold = "", chargedAfter = "", newestPaid = false;
  const newest = sub.invoice_ids?.[0];
  for (const id of (sub.invoice_ids ?? []).slice(0, 8).reverse()) {
    if (seen.has(id)) continue;
    const inv = await readInvoice(id);
    const status = String(inv?.status ?? "");
    if (status !== "PAID") {
      // Not paid yet: looked at again next time. Cancelled or refunded before it was ever seen: never a payment.
      if (/^(CANCELED|REFUNDED|FAILED)$/.test(status)) seen.add(id);
      continue;
    }
    seen.add(id);
    if (id === newest) newestPaid = true;
    const due = dueDay(inv);
    // The first week was paid as they joined: its invoice, if Square shows one only later, isn't a second payment.
    // (Square's own start day as well: it is in the subscription's time zone, which needn't be the studio's.)
    if (due && (due <= joinedDay || (isDay(sub.start_date) && due <= sub.start_date))) continue;
    paid++;
    if (due && m.holdFrom && m.holdResume && due >= m.holdFrom && due < m.holdResume) chargedOnHold = due;
    // They asked to cancel, were told the day it ends, and a payment due on or after that day was taken.
    // (Notice given before the term was finished: only a payment beyond the term's own. One of the term's, taken later
    // than planned because a week went unpaid on the way, was owed.) Also where that notice had become a stop meanwhile.
    const leaving = m.status === "cancel-requested" || (m.status === "stopped" && Boolean(m.cancelRequestedAt));
    if (due && leaving && m.cancelEnds && due >= m.cancelEnds && (!m.cancelAt || m.weeksPaid + paid > m.weeks)) chargedAfter = due;
    const next = due ? M.addDays(due, 7) : "";
    if (next && next > payDayOf(expiration)) expiration = `${next} 23:59`;
  }
  // Square's own word for how far it has charged (the day the next payment is due), when its newest invoice is one just seen paid.
  const through = payDayIn(sub, sub.charged_through_date);
  if (paid && newestPaid && through > payDayOf(expiration)) expiration = `${through} 23:59`;
  // Square says it has billed further than any invoice it shows (to prove with Square: that every weekly charge has one).
  // That day is the one invoiced through, paid or not, so it is never counted as a payment by itself.
  if (!sub.invoice_ids?.length && through && payDayOf(m.expiration) && through > payDayOf(m.expiration))
    console.warn("member square: Square has billed a week and shows no invoice for it", m.id, sub.charged_through_date);
  const weeksPaid = m.weeksPaid + paid;
  if (paid) {
    fields.weeksPaid = weeksPaid;
    fields.expiration = expiration;
    if (found) found.renewed += paid;
  }
  if (seen.size !== (m.invoices ?? []).length) fields.invoices = (sub.invoice_ids ?? []).filter((id) => seen.has(id)).slice(0, 40);

  const counted = { ...m, weeksPaid, expiration } as Member;
  const over = ENDED.test(String(sub.status ?? "")) || (isDay(sub.canceled_date) && today > sub.canceled_date);
  // The payment that was due (at the end of the paid week, or after a hold) still hasn't been made by 9 the next morning.
  const due = nextDue(counted);
  const late = !over && Boolean(due) && now >= M.dayStart(M.addDays(due, 1)) + 9 * 3_600_000;
  // Notice given early, and the minimum term's payments not all made: an ending now is a stop, not the end they asked for.
  const owing = m.status === "cancel-requested" && Boolean(m.cancelAt) && weeksPaid < m.weeks;
  let status = m.status;

  if (over) {
    if (m.status === "cancel-requested" && !owing) {
      status = "cancelled";
      if (found) found.ended++;
      await M.memberEnded(counted);
    } else if (m.status === "active" || owing) {
      status = "stopped";
      if (found) found.stopped++;
      await studioStopped(counted, "ended");
    } else if (m.status === "stopped" && Boolean(m.cancelRequestedAt) && Boolean(m.cancelAt) && paid && weeksPaid >= m.weeks) {
      // They had given notice, a payment failed, Square ended it, and they have now paid what was owed: the end they asked for.
      status = "cancelled";
      if (found) found.ended++;
      await M.memberEnded(counted);
    }
  } else if (m.status === "stopped" && (!late || (Boolean(m.cancelRequestedAt) && weeksPaid >= m.weeks))) {
    // The payment has been made (or the studio started it again in Square). Notice they had given to cancel still stands.
    // With that notice, the term's last payment now made is enough, whatever Square has invoiced since: the term is
    // paid, so the cancel they were promised goes to Square (below) and nothing later is theirs to pay.
    status = m.cancelRequestedAt ? "cancel-requested" : "active";
    if (found) found.back++;
  } else if (late && (m.status === "active" || owing)) {
    status = "stopped";
    if (found) found.stopped++;
    await studioStopped(counted, "unpaid");
  }
  if (status !== m.status) {
    fields.status = status;
    fields.stoppedAt = status === "active" || status === "cancel-requested" ? "" : iso(now);
  }

  // The cancel in Square that is due now: the last payment of the minimum term has been taken (notice was
  // given early), or the call didn't go through when they asked. Square then stops at the end of the paid week.
  if (status === "cancel-requested" && !over && !isDay(sub.canceled_date) && (!m.cancelAt || weeksPaid >= m.weeks)) {
    try {
      await square(`subscriptions/${encodeURIComponent(m.subId)}/cancel`, {});
      if (found) found.reminded++;
    } catch (e) {
      if (found) found.errors++;
      console.error("member square: cancel", m.id, e);
    }
  }

  if (status === "active" && m.holdFrom && m.holdTo && m.holdResume) {
    // Two days before it ends, the member is told when payments start again.
    if (!m.holdEndTold && today >= M.addDays(m.holdTo, -2) && today <= m.holdTo && M.EMAIL.test(m.email)) {
      fields.holdEndTold = true;
      await M.memberHoldEnding(counted);
    }
    // Payments have started again after it: the term's end no longer needs the hold added on.
    if (paid && today >= m.holdResume && m.holdStudio !== "moved" && m.holdStudio !== "charged") fields.holdStudio = "moved";
    if (chargedOnHold && m.holdStudio !== "charged") {
      fields.holdStudio = "charged";
      if (found) found.errors++;
      console.error("member square: charged during a hold", m.id, m.holdFrom, m.holdResume);
      await studioChargedAgain(counted, "hold", chargedOnHold).catch((e) => console.error("member square: email", m.id, e));
    }
    // A hold still to come that Square no longer has booked: someone has to look (said once).
    if (today < m.holdFrom && Array.isArray(sub.actions) && !sub.actions.some((a) => a.type === "PAUSE") && !m.holdWarned) {
      fields.holdWarned = true;
      if (found) found.errors++;
      console.error("member square: a hold is booked here and not in Square", m.id, m.holdFrom);
    }
  }

  if (chargedAfter) {
    if (found) found.errors++;
    console.error("member square: charged after cancelling", m.id, chargedAfter);
    await studioChargedAgain(counted, "cancel", chargedAfter).catch((e) => console.error("member square: email", m.id, e));
  }

  // This week's code: one for each paid week, while the membership runs and the week isn't over.
  const running = (status === "active" || status === "cancel-requested") && Boolean(payDayOf(expiration)) && payDayOf(expiration) >= today;
  if (running && m.codeFor !== expiration) {
    try {
      const coded = await newCode({ ...counted, certId: m.certId });
      Object.assign(fields, coded);
      // Kept at once: a run cut off before the save below would make this week's code a second time.
      await Store.updateRow(m.id, coded).catch(() => {});
      // The week's sessions are there to book: the member is told, once for the week (not for the first payment: the welcome says it).
      await M.tellSessionsReady({ ...counted, ...coded, status } as Member, now).catch((e) => console.error("member square: sessions-ready email", m.id, e));
    } catch (e) {
      if (found) found.errors++;
      console.error("member square: code", m.id, e);
    }
  }
  // The paid week is over and no new one is paid for (on hold, a payment not made, the end): its code has run out in Acuity too.
  if (!running && m.certId) Object.assign(fields, { certId: 0, certIds: [...(m.certIds ?? []), m.certId].slice(-12) });
  fields.updatedAt = iso(now);
  await Store.updateRow(m.id, fields);
}

/** A payment Square took that shouldn't have been: during a hold, or after the end a cancelling member was told. Once for each. */
async function studioChargedAgain(m: Member, why: "hold" | "cancel", due: string) {
  const plan = M.planOf(m);
  const name = M.nameOf(m);
  return M.tellStudio(
    `${why === "hold" ? "Charged during a hold" : "Charged after cancelling"}: ${plan?.name ?? "membership"}, ${name || m.email}`,
    {
      title: why === "hold" ? "A member on hold was charged" : "A member who cancelled was charged again",
      intro:
        why === "hold"
          ? `${name || "A member"}’s ${plan?.name ?? ""} membership is on hold from ${M.holdRange(m)}, but Square took the payment due on ${M.dayText(due)}.`
          : `${name || "A member"} asked to cancel their ${plan?.name ?? ""} membership${m.cancelRequestedAt ? ` on ${M.longDay(Date.parse(m.cancelRequestedAt))}` : ""}, but Square took another weekly payment on ${M.dayText(due)}.`,
      rows: [...M.memberRows(m), ...((why === "hold" ? [["On hold", M.holdRange(m)], ["Payments start again", M.dayText(m.holdResume)]] : [["Weekly payments made", String(m.weeksPaid)]]) as [string, string][])],
      after: ["Please refund that payment in Square. Your web developer has been told, and will check why it was taken."],
    },
    m.email,
  );
}

async function studioStopped(m: Member, why: "unpaid" | "ended") {
  const plan = M.planOf(m);
  const name = M.nameOf(m) || m.email;
  const { left, amount } = M.owed(m);
  const until = M.acuityTime(m.expiration);
  const due = nextDue(m);
  const rows: [string, string][] = [
    ...M.memberRows(m),
    ["Weekly payments made", `${m.weeksPaid} of ${m.weeks} in the minimum term`],
    ...(left ? ([["Still owed", `${left} weekly payment${left === 1 ? "" : "s"}, ${M.money(amount)}`]] as [string, string][]) : []),
  ];
  if (why === "unpaid")
    return M.tellStudio(
      `Payment failed: ${plan?.name ?? "membership"}, ${name}`,
      {
        title: "A weekly membership payment failed",
        intro: `${M.nameOf(m) || "A member"}’s ${plan?.name ?? ""} payment${due ? ` due on ${M.dayText(due)}` : ""} didn’t go through. Square has emailed them a link to pay. Until it’s paid they have no sessions to book.`,
        rows,
        after: ["Their membership starts again by itself as soon as the payment is made. If it isn’t paid in a day or two, please contact them."],
      },
      m.email,
    );
  return M.tellStudio(
    `Membership stopped: ${plan?.name ?? "membership"}, ${name}`,
    {
      title: `${plan?.name ?? "A"} membership stopped`,
      intro: `${M.nameOf(m) || "A member"}’s ${plan?.name ?? ""} membership has stopped in Square${Number.isFinite(until) ? ` (paid until ${M.longDay(until)})` : ""}. It was cancelled there, or Square stopped it.`,
      rows,
      after: [left ? "This is before the end of their minimum term. Please contact them." : "Their minimum term was complete. If they didn’t mean to stop, they can join again from the membership page."],
    },
    m.email,
  );
}

/**
 * The morning check, before it looks for memberships with no member: the payment pages older than the two days
 * the sweep looks at them. Square lets a page be paid for as long as it exists, so one left open and paid a week
 * later was a weekly charge with no member. Each is looked at once a morning for as long as it is kept, and one
 * still unpaid when it is about to be forgotten here is taken down in Square, so it can't be paid after that.
 */
async function oldPages(now: number) {
  const run: Run = { ownOnly: true };
  const began = Date.now();
  // The ones about to be forgotten first, so each is looked at (and taken down) before it is.
  for (const q of (await Store.allCheckouts()).sort((a, b) => a.expires - b.expires)) {
    if (q.member || now - Date.parse(q.at) < 2 * M.DAY) continue;
    // Never so long that the look for memberships with no member, after this, isn't reached.
    if (Date.now() - began > 90_000) {
      console.warn("member square: the morning check stopped looking at old payment pages after 90 seconds");
      break;
    }
    try {
      if ((await settle(q, now, run)) || run.begun) continue;
      // Forgotten here within two days (the table deletes late, never early), and nothing paid on it.
      if (q.linkId && q.expires - Math.floor(now / 1000) < 2 * 86_400) {
        await square(`online-checkout/payment-links/${encodeURIComponent(q.linkId)}`, undefined, "DELETE").catch((e) => {
          // Gone from Square already: the same result.
          if (!/^Square 404\b/.test(String((e as Error)?.message))) throw e;
        });
        // No page any more: asked again in this visit, a new one is made.
        await Store.updateRow(q.id, { linkId: "", url: "" });
      }
    } catch (e) {
      console.error("member square: an old payment page", q.id, e);
    }
  }
}

/**
 * The morning check: a weekly membership in Square that no member here has. Someone is being charged
 * every week and has no member page, so someone has to look. Said once for each (an alarm), and only
 * while memberships are paid on Square.
 */
export async function strays(now = Date.now(), found?: Counts): Promise<number> {
  if (!squareOn()) return 0;
  const ours = new Set(PLANS.map(variationOf).filter(Boolean));
  if (!ours.size) return 0;
  await oldPages(now);
  const known = new Set((await Store.allMembers()).map((m) => m.subId).filter(Boolean));
  const location = await squareLocation();
  let cursor = "", n = 0;
  for (let page = 0; page < 20; page++) {
    const r = await square("subscriptions/search", { limit: 200, ...(cursor ? { cursor } : {}), query: { filter: { location_ids: [location] } } });
    for (const sub of (r.subscriptions ?? []) as Sub[]) {
      // Half an hour old at least: a membership just paid for is still being joined.
      if (!ours.has(String(sub.plan_variation_id ?? "")) || known.has(sub.id) || ENDED.test(String(sub.status ?? "")) || !(Date.parse(String(sub.created_at ?? "")) < now - 30 * MINUTE)) continue;
      if (!(await Store.putNew({ id: `stray#${numberOf(sub.id)}`, kind: "stray", at: iso(now), expires: M.seconds() + 180 * 86_400 }))) continue;
      n++;
      if (found) found.errors++;
      console.error("member square: a membership in Square has no member here", sub.id);
    }
    cursor = String(r.cursor ?? "");
    if (!cursor) break;
  }
  return n;
}

/* ───────────────────────────── Square's webhooks ───────────────────────────── */

/** True if Square signed this body: base64 HMAC-SHA256 of the webhook's own address followed by the body, with its signature key. */
export function signedBySquare(body: string, signature: string, key: string, url: string): boolean {
  if (!signature || !key || !url) return false;
  const want = Buffer.from(createHmac("sha256", key).update(url + body, "utf8").digest("base64"));
  const got = Buffer.from(signature.trim());
  return want.length === got.length && timingSafeEqual(want, got);
}

/**
 * Square's webhook (x-square-hmacsha256-signature). Whatever it is about (a payment, an invoice, a
 * subscription), the member it belongs to is read from Square again; a subscription that is nobody's yet
 * may be a payment page just paid. A failure answers 500, so Square sends it again.
 */
export async function squareHook(raw: string, signature: string, now = Date.now()): Promise<Result> {
  const key = await param(process.env.SQUARE_HOOK_KEY_PARAM ?? "");
  if (!signedBySquare(raw, signature, key, process.env.SQUARE_HOOK_URL ?? "")) {
    // A warning, not an error: this address is public, and a call Square didn't sign is refused, not a failure.
    console.warn("square hook: a call Square didn't sign was refused");
    return M.bad(403, "bad signature");
  }
  const event = M.readJson(raw) as { type?: unknown; data?: { object?: Record<string, any> } };
  const type = String(event.type ?? "");
  const o = event.data?.object ?? {};
  const subId = String(o.subscription?.id ?? o.invoice?.subscription_id ?? "");
  const customer = String(o.subscription?.customer_id ?? o.invoice?.primary_recipient?.customer_id ?? o.payment?.customer_id ?? "");
  if (!/^(invoice|subscription|payment)\./.test(type) || (!subId && !customer)) return M.ok({ note: `ignored: ${type.slice(0, 60)}` });
  const everyone = await Store.allMembers();
  const theirs = everyone.filter((m) => m.billing === "square" && m.status !== "cancelled" && (subId ? m.subId === subId : m.customerId === customer));
  if (!theirs.length) {
    // A membership that has ended here: what Square still sends about it (its last invoice, its ending) is nobody's new payment.
    if (subId && everyone.some((m) => m.subId === subId)) return M.ok({ note: "ended" });
    // Nobody's yet: the first payment of someone who hasn't come back to the Join page.
    let joined = 0;
    if (type.startsWith("subscription.") || type.startsWith("invoice.")) {
      const run: Run = {};
      const waiting = (await Store.allCheckouts()).filter((q) => !q.member);
      const old = (q: Checkout) => !(now - Date.parse(q.at) < 2 * M.DAY);
      // The page this subscription keeps as its order, if it does: also one left open and paid days later (Square lets
      // a page be paid for as long as it exists), which nothing else here looks at before the next morning.
      const kept = subId && waiting.length ? templatesOf((await readSub(subId).catch(() => undefined)) ?? { id: subId }) : [];
      const named = (q: Checkout) => [q.orderId, ...(q.orders ?? [])].some((id) => kept.includes(id));
      const began = Date.now();
      let failed: unknown;
      // The page this subscription keeps first (however old), then every page of the last two days, as before.
      for (const q of [...waiting.filter(named), ...mixed(waiting.filter((q) => !named(q) && !old(q)))]) {
        // Square waits ten seconds for its answer. Pages not reached by then are the sweep's, within ten minutes.
        if (Date.now() - began > 8_000) break;
        try {
          if (await settle(q, now, run)) joined++;
        } catch (e) {
          // One page that can't be read doesn't keep the pages after it from being looked at.
          failed ??= e;
          console.warn("member square: a payment page couldn't be looked at for a webhook", q.id, String((e as Error)?.message ?? e));
        }
      }
      // Nobody joined and a page couldn't be read: a failure, as before (answered 500, so Square sends this again).
      if (failed && !joined) throw failed;
    }
    return M.ok({ note: joined ? "member" : "no member" });
  }
  let left = 0;
  for (const m of theirs) if (!(await syncMember(m, now))) left++;
  // A member another run is reading, and slowly: not read here. Square sends a webhook again that isn't answered
  // with a 2xx (a minute on at the soonest; seen in its documents), and by then that run is done.
  if (left) return M.bad(409, "This member is being read by another run. Send this again.");
  return M.ok({ note: "read again", members: theirs.length });
}

/* ───────────────────────────── a member cancels, or books a hold ───────────────────────────── */

/**
 * Takes a hold that hasn't started off Square: the pause, and the start-again that came with it. (Square
 * takes the start-again off with the pause and answers "not found" when asked for it as well: seen in its test mode.)
 */
async function dropPause(m: Member) {
  let pause = m.holdAction ?? "", resume = m.holdResumeAction ?? "";
  if (!pause) {
    const actions = (await readSub(m.subId!))?.actions ?? [];
    pause = actions.find((a) => a.type === "PAUSE")?.id ?? "";
    resume = actions.find((a) => a.type === "RESUME")?.id ?? "";
    // Square has no pause booked: there is nothing to take off.
    if (!pause && !resume) return;
  }
  const drop = (id: string) => square(`subscriptions/${encodeURIComponent(m.subId!)}/actions/${encodeURIComponent(id)}`, undefined, "DELETE");
  // Gone from Square already (taken off there, or by an earlier try here whose answer never arrived): the same result.
  // (Both callers take off a hold that hasn't started, so one Square doesn't have is one that isn't booked.)
  if (pause)
    await drop(pause).catch((e) => {
      if (!/^Square 404\b/.test(String((e as Error)?.message))) throw e;
      console.warn("member square: the pause of a hold was already gone from Square", m.id);
    });
  // With the pause gone there is nothing to start again from: if this one is already gone too, that is the same result.
  if (resume)
    await drop(resume).catch((e) => {
      if (!/^Square 404\b/.test(String((e as Error)?.message))) console.warn("member square: the start-again after a hold wasn't taken off", m.id, String((e as Error).message));
    });
}

/**
 * POST /api/gift/member/cancel, for one of these members. The notice is kept first: it is theirs whatever
 * Square answers. After the minimum term Square is told now and stops at the end of the paid week. Before
 * it, nothing is told yet: the payments of the term are still due, and the morning check (or the webhook
 * of the last one) tells Square once the last is taken. A call that fails is made again by the morning check.
 */
export async function memberCancel(m: Member, email: string, now = Date.now()): Promise<Result> {
  // In turn (see inTurn), and as the member is by then. Asked twice at once (two tabs): the second finds it done, and is answered as the route answers that.
  return inTurn(m.id, async () => {
    const row = (await Store.getRow<Member>(m.id)) ?? m;
    if (row.status === "cancel-requested") return M.ok(await M.memberView(email));
    if (row.status !== "active") return M.bad(400, "This membership has already ended.");
    return cancelNow(row, email, now);
  });
}

async function cancelNow(m: Member, email: string, now: number): Promise<Result> {
  const today = M.perthDay(now), at = iso(now);
  const plan = M.planOf(m);
  const name = M.nameOf(m);
  const early = !M.termDone(m, now);
  const lastPay = early ? M.cancelFrom(m) : "";
  const left = Math.max(0, m.weeks - m.weeksPaid);
  // On hold already: the week paid for is over, so it ends today.
  const held = !early && Boolean(m.holdFrom && m.holdResume) && today >= m.holdFrom! && today < m.holdResume!;
  let endDay = early ? M.addDays(lastPay, 7) : held ? today : M.payDay(m);
  // A hold still to come is dropped: the membership ends before it would begin.
  const dropHold = !early && Boolean(m.holdFrom) && today < m.holdFrom!;
  await Store.updateRow(m.id, { status: "cancel-requested", cancelRequestedAt: at, cancelAt: early ? endDay : "", cancelEnds: endDay, cancelReminded: false, updatedAt: at, ...(dropHold ? { ...M.NO_HOLD, holdAction: "", holdResumeAction: "" } : {}) });

  let stopped = true;
  // Asked on the day a payment is due, after Square had begun the new week: that week is their last, and it is paid for.
  let oneMore = false;
  if (!early) {
    try {
      if (dropHold) await dropPause(m).catch((e) => console.error("member square: hold not taken off before a cancel", m.id, e));
      // Square ends it on the day the next payment would have been due (seen in its test mode): the end of the paid week.
      const ended = (await square(`subscriptions/${encodeURIComponent(m.subId!)}/cancel`, {})).subscription as Sub | undefined;
      const until = payDayIn(ended, ended?.canceled_date);
      if (!held && until && endDay && until > endDay) {
        endDay = until;
        oneMore = true;
        await Store.updateRow(m.id, { cancelEnds: endDay });
      }
    } catch (e) {
      stopped = false;
      console.error("member square: cancel", m.id, e);
    }
  }
  const endsText = endDay ? M.dayText(endDay) : "the end of their current week";

  await M.tellStudio(
    `Cancel membership: ${plan?.name ?? "membership"}, ${name || m.email}`,
    early
      ? {
          title: "A member asked to cancel at the end of their minimum term",
          intro: `${name || "A member"} asked to cancel their ${plan?.name ?? ""} membership from their member page. This is their written notice. Their minimum term isn’t finished: ${left} weekly payment${left === 1 ? "" : "s"} remain${left === 1 ? "s" : ""}, and the membership ends on ${endsText}.`,
          rows: [...M.memberRows(m), ["Weekly payments made", `${m.weeksPaid} of ${m.weeks}`], ["Asked", M.longDay(now)], ["Last payment", M.dayText(lastPay)], ["Ends", endsText]],
          after: [`Nothing for you to do: their weekly payments carry on until ${M.dayText(lastPay)} and stop by themselves after that one.`, "We’ll email them when the membership has ended."],
        }
      : {
          title: "A member asked to cancel",
          intro: `${name || "A member"} asked to cancel their ${plan?.name ?? ""} membership from their member page. This is their written notice. Their minimum term is complete.${held ? ` They are on hold until ${M.dayText(m.holdTo)}, so it ends today.` : ""}`,
          rows: [...M.memberRows(m), ["Weekly payments made", String(m.weeksPaid)], ["Asked", M.longDay(now)], ["Ends", endsText]],
          after: [
            stopped
              ? `Nothing for you to do: their payments have been stopped${oneMore ? `. The payment due on ${M.dayText(M.payDay(m))} is their last` : ", and no more are taken"}.${held ? "" : " They can use their sessions until then."}`
              : "Their payments couldn’t be stopped in Square just now. We’ll keep trying, and your web developer has been told.",
            ...(dropHold ? [`Their hold from ${M.holdRange(m)} no longer applies.`] : []),
            "We’ll email them when the membership has ended.",
          ],
        },
    m.email,
  ).catch((e) => console.error("cancel email", e));
  await M.tellMember(
    m.email,
    `Your StretchFLEX ${plan?.name ?? ""} cancellation`.replace(/\s+/g, " "),
    early
      ? {
          title: "We’ve got your cancellation",
          intro: `Hi ${m.firstName || "there"}, we’ve received your request to cancel your ${plan?.name ?? "StretchFLEX"} membership. It will end on ${endsText}, at the end of your minimum term.`,
          rows: [["Membership", plan ? `${plan.name}, ${plan.price} a week` : "Membership"], ["Weekly payments left", `${left}, the last on ${M.dayText(lastPay)}`], ["Ends", endsText]],
          after: [
            "Until then your membership carries on as usual, and you can book your sessions each week. You won’t be charged after your last payment.",
            "Changed your mind, or have a question? Call us on 0432 569 077 or email info@stretchflex.au.",
          ],
        }
      : {
          title: "We’ve got your cancellation",
          intro: `Hi ${m.firstName || "there"}, we’ve received your request to cancel your ${plan?.name ?? "StretchFLEX"} membership.`,
          rows: [["Membership", plan ? `${plan.name}, ${plan.price} a week` : "Membership"], ["Ends", endsText]],
          after: [
            held
              ? "Your membership was on hold, so it ends today, and you won’t be charged again."
              : oneMore
                ? `Your payment due on ${M.dayText(M.payDay(m))} is your last one. Your membership ends on ${endsText}, and you can book your sessions until then.`
                : "Your membership ends at the end of your current week, and you won’t be charged after that. You can still use any sessions left this week.",
            "Changed your mind, or have a question? Call us on 0432 569 077 or email info@stretchflex.au.",
          ],
        },
  ).catch((e) => console.error("cancel email", e));
  return M.ok(await M.memberView(email));
}

/**
 * POST /api/gift/member/hold, for one of these members: Square is told to pause from one of their own
 * payment dates, for 1 to 4 weeks, and the day to start again. Nothing is kept unless Square books
 * exactly those two days.
 *
 * Seen with Square itself (its test mode, 27 December 2026): given both days it books both as asked, a
 * week or twelve ahead. Asked by a number of weeks instead, it counts them from the week now paid for and
 * not from the day the pause starts, so a hold starting later came out short; and a pause on a day that
 * isn't one of its payment days is moved to the next one without a word. To prove (a pause is booked in
 * its test mode to be looked at): that no payment is taken in it and the first one after is taken on the
 * day it ends.
 */
export async function memberHold(m: Member, email: string, b: Record<string, unknown>, now = Date.now()): Promise<Result> {
  // In turn, and as the member is by then: asked twice at once, the second is told the hold is already theirs, and Square is asked once.
  return inTurn(m.id, async () => holdNow((await Store.getRow<Member>(m.id)) ?? m, email, b, now));
}

async function holdNow(m: Member, email: string, b: Record<string, unknown>, now: number): Promise<Result> {
  if (m.status !== "active") return M.bad(400, m.status === "cancel-requested" ? "This membership is being cancelled, so it can’t go on hold." : "This membership isn’t running, so it can’t go on hold.");
  if (m.holdFrom) return M.bad(400, "Each membership includes one hold, and this one already has it.");
  const today = M.perthDay(now);
  const from = String(b.from ?? ""), days = Number(b.days);
  if (!HOLD_WEEKS.includes(days)) return M.bad(400, "Choose how long your hold is: 1 to 4 weeks.");
  const starts = M.holdStarts(M.acuityTime(m.expiration), now);
  if (!starts.includes(from)) return M.bad(400, `Choose one of your payment dates for your hold to start on. It needs 7 days’ notice, so the earliest is ${M.dayText(starts[0]) || "not known yet: please call us on 0432 569 077"}.`);

  const resume = M.addDays(from, days);
  const action = (id: string) => `subscriptions/${encodeURIComponent(m.subId!)}/actions/${encodeURIComponent(id)}`;
  let actions: Action[] = [];
  try {
    const r = await square(`subscriptions/${encodeURIComponent(m.subId!)}/pause`, { pause_effective_date: from, resume_effective_date: resume, resume_change_timing: "IMMEDIATE", pause_reason: "Hold booked by the member" });
    actions = (r.actions ?? r.subscription?.actions ?? []) as Action[];
    // Taken, and the answer doesn't say what was booked: read from the subscription.
    if (!actions.some((a) => a.type === "PAUSE")) actions = (await readSub(m.subId!).catch(() => undefined))?.actions ?? actions;
  } catch (e) {
    // No answer, or a refusal: Square may hold exactly this pause all the same (its answer was lost, now or at an earlier try).
    actions = (await readSub(m.subId!).catch(() => undefined))?.actions ?? [];
    if (!actions.some((a) => a.type === "PAUSE" && a.effective_date === from) || !actions.some((a) => a.type === "RESUME" && a.effective_date === resume)) {
      console.error("member square: pause", m.id, from, days, e);
      return M.bad(502, "We couldn’t book your hold just now. Please try again, or call us on 0432 569 077.");
    }
    console.warn("member square: Square already has this hold booked", m.id, from, String((e as Error)?.message ?? e));
  }
  const paused = actions.find((a) => a.type === "PAUSE"), restart = actions.find((a) => a.type === "RESUME");
  // Any other days than the ones asked for: taken off again, and nothing is kept. A member is never told dates Square doesn't hold.
  if (paused?.effective_date !== from || restart?.effective_date !== resume) {
    console.error("member square: Square booked a hold on other days than asked", m.id, `${from} to ${resume}`, actions.map((a) => `${a.type} ${a.effective_date}`).join(", ") || "nothing");
    if (paused?.id) await square(action(paused.id), undefined, "DELETE").catch((e) => console.error("member square: a hold on the wrong days wasn't taken off", m.id, e));
    return M.bad(502, "We couldn’t book your hold just now. Please try again, or call us on 0432 569 077.");
  }
  const hold = {
    holdFrom: from,
    holdTo: M.addDays(from, days - 1),
    holdResume: resume,
    holdAskedAt: iso(now),
    holdStudio: "" as const,
    holdEndTold: false,
    holdAction: paused.id ?? "",
    holdResumeAction: restart.id ?? "",
  };
  await Store.updateRow(m.id, { ...hold, holdWarned: false, updatedAt: hold.holdAskedAt });
  const held = { ...m, ...hold } as Member;
  const plan = M.planOf(m);
  const name = M.nameOf(m);
  const notice = Math.round((M.dayStart(from) - M.dayStart(today)) / M.DAY);
  await M.tellStudio(
    `Hold booked: ${plan?.name ?? "membership"}, ${name || m.email}`,
    {
      title: "A member booked a hold",
      intro: `${name || "A member"} put their ${plan?.name ?? ""} membership on hold from ${M.holdRange(held)} (${days} days), from their member page. This is their written notice, ${notice} days ahead. Each membership includes one hold of up to 30 days.`,
      rows: [...M.memberRows(held), ["On hold", M.holdRange(held)], ["Payments start again", M.dayText(hold.holdResume)]],
      after: ["Nothing for you to do: no payment is taken during the hold, and payments start again by themselves.", "Time on hold doesn’t count towards their minimum term: “Can cancel from” above already allows for it."],
    },
    m.email,
  ).catch((e) => console.error("hold email", e));
  await M.tellMember(m.email, `Your StretchFLEX ${plan?.name ?? ""} hold is booked`.replace(/\s+/g, " "), {
    title: "Your hold is booked",
    intro: `Hi ${m.firstName || "there"}, your ${plan?.name ?? "StretchFLEX"} membership will be on hold from ${M.holdRange(held)}. No payments are taken in that time.`,
    rows: [
      ["Membership", plan ? `${plan.name}, ${plan.price} a week` : "Membership"],
      ["On hold", M.holdRange(held)],
      ["Next payment after", M.dayText(hold.holdResume)],
      ["Minimum term", M.termDone(held, now) ? "" : `Now ends ${M.dayText(M.addDays(M.cancelFrom(held), 7))}`],
    ],
    buttons: [[`${M.SITE()}${MEMBER_PAGE}`, "Member log in"]],
    after: [
      "This is the one hold included with your membership. Time on hold doesn’t count towards your minimum term.",
      "Plans changed? You can cancel the hold from your member page until the day before it starts. Questions? Call us on 0432 569 077 or email info@stretchflex.au.",
    ],
  }).catch((e) => console.error("hold email", e));
  return M.ok(await M.memberView(email));
}

/** POST /api/gift/member/hold-cancel, for one of these members: the pause is taken off Square, and the hold isn't used up. */
export async function memberHoldCancel(m: Member, email: string, now = Date.now()): Promise<Result> {
  return inTurn(m.id, async () => holdCancelNow((await Store.getRow<Member>(m.id)) ?? m, email, now));
}

async function holdCancelNow(m: Member, email: string, now: number): Promise<Result> {
  if (!m.holdFrom) return M.ok(await M.memberView(email));
  if (M.perthDay(now) >= m.holdFrom) return M.bad(400, "Your hold has already started. To change it, please call us on 0432 569 077.");
  try {
    await dropPause(m);
  } catch (e) {
    console.error("member square: hold not taken off", m.id, e);
    return M.bad(502, "We couldn’t cancel your hold just now. Please try again, or call us on 0432 569 077.");
  }
  await Store.updateRow(m.id, { ...M.NO_HOLD, holdAction: "", holdResumeAction: "", holdWarned: false, updatedAt: iso(now) });
  const plan = M.planOf(m);
  const name = M.nameOf(m);
  await M.tellStudio(
    `Hold cancelled: ${plan?.name ?? "membership"}, ${name || m.email}`,
    {
      title: "A member cancelled their hold",
      intro: `${name || "A member"} cancelled the hold on their ${plan?.name ?? ""} membership (${M.holdRange(m)}) from their member page. Their weekly payments carry on as usual.`,
      rows: [["Member", name || "No name given"], ["Email", m.email || "Not given"], ["Membership", plan ? `${plan.name}, ${plan.price} a week` : `Product ${m.product}`], ["Hold cancelled", M.holdRange(m)]],
      after: ["Nothing for you to do."],
    },
    m.email,
  ).catch((e) => console.error("hold email", e));
  await M.tellMember(m.email, `Your StretchFLEX ${plan?.name ?? ""} hold is cancelled`.replace(/\s+/g, " "), {
    title: "Your hold is cancelled",
    intro: `Hi ${m.firstName || "there"}, the hold on your ${plan?.name ?? "StretchFLEX"} membership (${M.holdRange(m)}) is cancelled. Your membership and weekly payments carry on as usual.`,
    rows: [["Membership", plan ? `${plan.name}, ${plan.price} a week` : "Membership"], ["Next payment", M.dayText(M.payDay(m))]],
    after: ["Your one hold is still yours to use another time. Questions? Call us on 0432 569 077 or email info@stretchflex.au."],
  }).catch((e) => console.error("hold email", e));
  return M.ok(await M.memberView(email));
}
