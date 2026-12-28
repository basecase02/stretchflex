// Memberships, after Acuity's checkout on /membership/join has taken the first payment.
//
//   POST /api/gift/acuity-hook          Acuity's webhooks: a paid order (a new member) and a booking
//                                       made or moved (a membership code used by someone else)
//   GET  /api/gift/membership-paid      ?p=<plan>&o=<order> or &since=<ms>&v=<visit>: has the Join
//                                       page's membership been paid? (paid or not, and nothing else)
//   POST /api/gift/member/code          { email } → a 6-digit sign-in code, emailed to a member, or to
//                                       anyone Acuity has a booking for (the page shows them their bookings)
//   POST /api/gift/member/verify        { email, code } → signed in for 30 days (cookie)
//   GET  /api/gift/member/me            the signed-in client's memberships (if any) and bookings, live from Acuity
//   POST /api/gift/member/book          { session, time } → a signed-in member books a session their membership
//                                       pays for: only the time is asked. Their details are the ones they joined
//                                       with and the code is read from Acuity here, so neither comes from the browser
//   POST /api/gift/member/cancel        { id } → asks the studio to cancel, after the minimum term
//   POST /api/gift/member/move          { id, time } → moves a session booked with the membership, inside its own week
//   POST /api/gift/member/unbook        { id } → cancels a session booked with the membership
//   POST /api/gift/member/signout
//   { action: "members" }               every morning: orders the webhooks missed, and each
//                                       membership's code, to see weeks paid and memberships Acuity stopped
//
// What Acuity enforces by itself: the weekly price and billing, which sessions a code pays for,
// how many each week, and no carry-over. What it doesn't, and so happens here: telling the
// studio about a new member, a code used by someone else and a membership that stopped (Acuity
// cancels a subscription when a payment fails, and sends no webhook for that, or for a
// cancellation: a code whose expiry stops moving on is how it shows), and a member's own page.
// Acuity has no API to cancel a subscription: a member asks here, and the studio cancels it there.
//
// Members whose weekly payment is taken by Square (a member row with billing "square") are in
// ./member-square.ts: Square can be told to pause and to cancel, so for them nothing is done by hand.
// Everything here that is about Acuity's own billing leaves those members to that file.
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { MEMBER_PAGE, PLANS, factsOf, type Plan } from "../../src/content/memberships";
import { BOOKABLE } from "../../src/content/site";
import { GENDERS, STRETCH_TYPES } from "../../src/lib/session-questions";
import { isTestTag, tidyTag } from "../../src/lib/source-tag";
import { therapistFor } from "../../src/lib/therapist";
import { saveGender } from "./answers";
import { letter, type Letter } from "./member-emails";
import * as Sq from "./member-square";
import * as Store from "./member-store";
import type { Member } from "./member-store";
import { acuity, inTime, WRITE_MS } from "./in-time";
import { param, sendMail, underLimit } from "./services";
import { digits, isEmail, isTest } from "./unfinished-report";

/** The studio's inbox (STUDIO_EMAIL: Basecase's on a test copy of the site, as ./answers.ts). */
export const STUDIO = process.env.STUDIO_EMAIL || "info@stretchflex.au";
export const SITE = () => process.env.SITE_ORIGIN ?? "https://stretchflex.au";
const PERTH = "Australia/Perth";
export const DAY = 86_400_000;
export const WEEK = 7 * DAY;
const SESSION_DAYS = 30;
const CODE_MINUTES = 10;
const CODE_TRIES = 5;
export const MEMBER_COOKIE = "sf_member";
const COOKIE_PATH = "/api/gift/member";

export type Result = { status: number; body: Record<string, unknown>; cookies?: string[] };
export const ok = (body: Record<string, unknown> = {}): Result => ({ status: 200, body: { ok: true, ...body } });
export const bad = (status: number, error: string): Result => ({ status, body: { error } });

export const EMAIL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i;
export const text = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
export const lower = (v: unknown) => text(v, 120).toLowerCase();
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
export const seconds = () => Math.floor(Date.now() / 1000);
export const nameOf = (m: { firstName?: string; lastName?: string }) => `${m.firstName ?? ""} ${m.lastName ?? ""}`.trim();
/** Names compared as people write them: case, accents, spaces and punctuation aside. */
const sameName = (a: string, b: string) => {
  const n = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  return n(a) === n(b);
};

/* ───────────────────────────── dates ───────────────────────────── */

/** A day in Perth as yyyy-mm-dd. */
export const perthDay = (ms: number) => new Date(ms).toLocaleDateString("en-CA", { timeZone: PERTH });
/** "Wednesday 30 December 2026". */
export const longDay = (ms: number) => new Date(ms).toLocaleDateString("en-AU", { timeZone: PERTH, weekday: "long", day: "numeric", month: "long", year: "numeric" });
/** A code's expiry and a booking's time have no zone; they are the studio's (Perth). "2026-12-30 23:59", "2029-12-05". */
export function acuityTime(s: unknown, endOfDay = true): number {
  const m = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2})(?::(\d{2}))?)?/.exec(String(s ?? ""));
  if (!m) return NaN;
  return Date.parse(`${m[1]}T${m[2] ?? (endOfDay ? "23:59" : "00:00")}:${m[3] ?? "00"}+08:00`);
}
/**
 * When an order was made. Acuity stamps an order with its own clock (US Central), not the studio's:
 * "2026-12-23 09:12:46" was 11:12 that night in Perth. Read as Perth time it lands 13 or 14 hours early,
 * which is the day before for anyone who joins in the morning.
 */
const ACUITY_CLOCK = "America/Chicago";
export function orderTime(s: unknown): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(s ?? ""));
  if (!m) return NaN;
  const shown = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0));
  // What Acuity's clock reads at a moment, written as if it were UTC.
  const reads = (ms: number) => {
    const p: Record<string, string> = {};
    for (const x of new Intl.DateTimeFormat("en-US", { timeZone: ACUITY_CLOCK, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(ms)) p[x.type] = x.value;
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  };
  // Start as if the clock were UTC and move by how far off that is; the second pass is for the days the clocks change.
  let at = shown;
  for (let i = 0; i < 2; i++) at += shown - reads(at);
  return at;
}
/** A Perth yyyy-mm-dd as the start of that day. */
export const dayStart = (day: string) => Date.parse(`${day}T00:00:00+08:00`);
/** A Perth day, n days on (Perth keeps one clock all year). */
export const addDays = (day: string, n: number) => perthDay(dayStart(day) + n * DAY);
/** "Wednesday 30 December 2026" for a Perth yyyy-mm-dd. */
export const dayText = (day?: string) => (day ? longDay(dayStart(day)) : "");
/** A day without its year, as "Monday 4 January". */
const plainDay = (day: string) => new Date(dayStart(day)).toLocaleDateString("en-AU", { timeZone: PERTH, weekday: "long", day: "numeric", month: "long" });
/** The Monday of the week a day (yyyy-mm-dd) is in: a member's week runs Monday to Sunday, Perth time. */
export const weekStart = (day: string) => addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
export type Week = { from: string; to: string };
export const weekOf = (day: string): Week => ({ from: weekStart(day), to: addDays(weekStart(day), 6) });
export const weekText = (w: Week) => `${plainDay(w.from)} to ${plainDay(w.to)}`;
/**
 * The weeks a member can book in (the studio's rule, 28 December 2026): this week only, Monday to
 * Sunday. On its Sunday, the day before the next one begins, next week opens as well.
 */
export function bookWeeks(now = Date.now()): { today: string; weeks: Week[] } {
  const today = perthDay(now), week = weekOf(today);
  return { today, weeks: today === week.to ? [week, weekOf(addDays(today, 1))] : [week] };
}

/* A hold (the terms, section 5): one per membership, up to 30 days, asked for at least 7 days before. */
const HOLD_NOTICE_DAYS = 7;
const HOLD_LENGTHS = [7, 14, 21, 28, 30];
/** How far ahead a hold can start. */
const HOLD_AHEAD_DAYS = 90;
/** The day a member's next payment is taken: the end of the week paid for. */
export const payDay = (m: Pick<Member, "expiration">) => {
  const t = acuityTime(m.expiration);
  return Number.isFinite(t) ? perthDay(t) : "";
};
const holdDays = (m: Member) => (m.holdFrom && m.holdTo ? Math.round((dayStart(m.holdTo) - dayStart(m.holdFrom)) / DAY) + 1 : 0);
/** A hold whose payment Acuity still shows on its old date (the studio moves it by hand). */
const holdToMove = (m: Member) => Boolean(m.holdFrom && m.holdResume) && m.holdStudio !== "moved" && m.holdStudio !== "charged";
/** The payment dates a hold can start on: the member's own, from 7 days ahead. */
export function holdStarts(paidUntil: number, now: number) {
  if (!Number.isFinite(paidUntil)) return [];
  const first = addDays(perthDay(now), HOLD_NOTICE_DAYS), last = addDays(perthDay(now), HOLD_AHEAD_DAYS);
  const out: string[] = [];
  let d = perthDay(paidUntil);
  while (d < first) d = addDays(d, 7);
  for (; d <= last && out.length < 8; d = addDays(d, 7)) out.push(d);
  return out;
}

/** The plan a membership row or order product belongs to. */
const planFor = (product: unknown): Plan | undefined => PLANS.find((p) => p.product === Number(product));
export const planOf = (m: Member) => PLANS.find((p) => p.slug === m.plan) ?? planFor(m.product);

/**
 * The day the last payment the minimum term asks for is taken: from then on a member may ask to
 * cancel. Counted from the payments made and the week paid for (each payment is taken as the
 * week before it ends), so a membership that stopped and began again isn't let out early by the
 * calendar. For one that never stopped or went on hold this is joined + (weeks - 1) weeks.
 */
export const cancelFrom = (m: Member) => {
  const paidUntil = acuityTime(m.expiration);
  if (m.weeksPaid < m.weeks && Number.isFinite(paidUntil)) {
    const last = perthDay(paidUntil + (m.weeks - m.weeksPaid - 1) * WEEK);
    // A hold puts off every payment from its first day on by its length: time on hold doesn't count towards the term.
    return holdToMove(m) && perthDay(paidUntil) <= m.holdFrom! && last >= m.holdFrom! ? addDays(last, holdDays(m)) : last;
  }
  return perthDay(Date.parse(m.joinedAt) + (m.weeks - 1) * WEEK);
};
/**
 * Whether the minimum term has been paid: every weekly payment it asks for taken. In Acuity a payment
 * shows here only at the next morning's check, so there the day the last one is due counts as well.
 * Paid on Square, a payment is counted within moments of being taken (its webhook, or the sweep), so only
 * the count is believed: on the day the last one is due, until Square has taken it, the term isn't done.
 * (Else a cancel that morning went to Square before the charge, and Square ended it there, a payment short.)
 */
export const termDone = (m: Member, now = Date.now()) => m.weeksPaid >= m.weeks || (m.billing !== "square" && perthDay(now) >= cancelFrom(m));
/** Weekly payments still owed under the minimum term, and what they come to. */
export const owed = (m: Member) => {
  const left = Math.max(0, m.weeks - m.weeksPaid);
  return { left, amount: left * (planOf(m)?.weekly ?? 0) };
};
export const money = (n: number) => `$${n.toLocaleString("en-AU", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

/* ───────────────────────────── emails ───────────────────────────── */

// The look is ./member-emails.ts: the booking emails' own. Who gets what follows the booking emails
// too (api/notify): the studio's notices go to every studio inbox with the member as Reply-To, a
// member's email has the studio as Reply-To, and both carry the hidden copy when one is set.

const inboxes = (v?: string) => (v ?? "").split(",").map((x) => x.trim()).filter((x) => EMAIL.test(x));
/** The studio's inboxes: STUDIO_TO (comma-separated) when set, else the one studio address. */
const studioTo = () => {
  const list = inboxes(process.env.STUDIO_TO);
  return list.length > 1 ? list : list[0] ?? STUDIO;
};
/** The hidden copy of the emails (COPY_TO, comma-separated), as the booking emails have. */
const copyTo = () => inboxes(process.env.COPY_TO);

/** `code`: only where Acuity has just given it (a new member); it isn't kept, so the studio's other emails leave it out. */
export const memberRows = (m: Member, code = ""): [string, string][] => {
  const plan = planOf(m);
  const rows: [string, string][] = [
    ["Member", nameOf(m) || "No name given"],
    ["Email", m.email || "Not given"],
    ["Phone", m.phone || "Not given"],
    ["Membership", plan ? `${plan.name}, ${plan.price} a week` : `Product ${m.product}`],
    ["Joined", longDay(Date.parse(m.joinedAt))],
    ["Minimum term", plan ? `${plan.term}: ${m.weeks} weekly payments` : `${m.weeks} weekly payments`],
    ["Can cancel from", longDay(dayStart(cancelFrom(m)))],
  ];
  return code ? [...rows, ["Code", code]] : rows;
};

export async function tellStudio(subject: string, body: Omit<Letter, "for">, replyTo?: string) {
  const { html, text: plain } = letter({ ...body, for: "studio" });
  await sendMail({ to: studioTo(), bcc: copyTo(), subject, html, text: plain, replyTo: replyTo && EMAIL.test(replyTo) ? replyTo : undefined });
}

/** An email to a member. `copy: false` for a sign-in code, which goes to nobody but them. */
export async function tellMember(to: string, subject: string, body: Omit<Letter, "for">, copy = true) {
  const { html, text: plain } = letter({ ...body, for: "member" });
  await sendMail({ to, bcc: copy ? copyTo() : [], subject, html, text: plain, replyTo: STUDIO });
}

/**
 * The member's welcome, the moment they've joined: their code (this email is how they get it),
 * what they pay and when, and how the membership works, in the site's own words.
 */
async function welcome(m: Member, plan: Plan, paid: string, code: string) {
  const until = acuityTime(m.expiration);
  const each = plan.sessions.map((x) => `${x.each} × ${BOOKABLE.find((b) => b.id === x.id)?.name ?? x.id}`).join(", ");
  // Booking starts on their member page: signed in, a member is asked only the time (memberBook below).
  const book = plan.sessions[0] ? `${MEMBER_PAGE}?book=${plan.sessions[0].id}` : MEMBER_PAGE;
  await tellMember(m.email, `Welcome to StretchFLEX ${plan.name}: your membership code`, {
    title: m.firstName ? `Welcome to ${plan.name}, ${m.firstName}.` : `Welcome to ${plan.name}.`,
    big: { label: "Your membership code", value: code },
    line: "This code is yours only. Please don’t share it with anyone.",
    intro: `Your ${plan.name} membership has started. To book, sign in to your member page with this email and pick a time: nothing more to pay and no code to type. If you ever book from our usual booking page instead, enter your code at the payment step.`,
    rows: [
      ["Membership", `${plan.name}, ${plan.price} a week`],
      ["Each week", each],
      ["Paid today", paid],
      ["Next payment", Number.isFinite(until) ? longDay(until) : ""],
      ["Minimum term", `${plan.term}: ${m.weeks} weekly payments`],
    ],
    buttons: [
      [`${SITE()}${book}`, "Book a session"],
      [`${SITE()}${MEMBER_PAGE}`, "Member log in"],
    ],
    facts: factsOf(plan),
    after: [
      "Your membership is for you only and can’t be shared, so please keep your code to yourself.",
      "The full details are in the Membership Terms and Conditions: stretchflex.au/membership-terms. Questions? Call us on 0432 569 077 or email info@stretchflex.au.",
    ],
  });
}

/* ───────────────────────────── Acuity's webhooks ───────────────────────────── */

/** True if Acuity signed this body with the API key: base64 HMAC-SHA256 in x-acuity-signature. */
export function signedByAcuity(body: string, signature: string, key: string): boolean {
  if (!signature || !key) return false;
  const want = Buffer.from(createHmac("sha256", key).update(body, "utf8").digest("base64"));
  const got = Buffer.from(signature.trim());
  return want.length === got.length && timingSafeEqual(want, got);
}

/** A webhook's body: form fields as Acuity sends them ("action=scheduled&id=1", "action=order.completed&id=2"), or JSON. */
export function readHook(body: string): { action: string; id: string } {
  let action = "", id = "";
  const t = body.trim();
  if (t.startsWith("{")) {
    try {
      const j = JSON.parse(t);
      action = String(j.action ?? "");
      id = String(j.id ?? "");
    } catch {}
  } else {
    const f = new URLSearchParams(t);
    action = f.get("action") ?? "";
    id = f.get("id") ?? "";
  }
  return { action: action.replace(/^appointment\./, ""), id };
}

/** Acuity's webhook. A failure answers 500, so Acuity tries again; the morning check also catches what's missed. */
export async function acuityHook(raw: string, signature: string): Promise<Result> {
  const key = await param(process.env.ACUITY_KEY_PARAM ?? "");
  if (!signedByAcuity(raw, signature, key)) {
    // A warning, not an error: this address is public, and a call Acuity didn't sign is refused, not a failure.
    // (An error line starting "acuity" sets off the "gift certificates or card checkout failing" alarm.)
    console.warn("membership hook: a call Acuity didn't sign was refused");
    return bad(401, "bad signature");
  }
  const { action, id } = readHook(raw);
  if (!/^\d{1,12}$/.test(id)) return bad(400, "no id");
  if (action === "order.completed") return ok(await handleOrder(Number(id), "webhook"));
  if (action === "scheduled" || action === "rescheduled") return ok(await checkBooking(Number(id)));
  return ok({ note: `ignored: ${action}` });
}

type AcuityOrder = { id: number; status: string; time: string; firstName?: string; lastName?: string; email?: string; phone?: string; total?: string | number; products?: { id: number; name?: string; quantity?: number }[] };
type AcuityCode = { id: number; certificate: string; productID: number; orderID: number | null; email?: string; expiration?: string | null; remainingCounts?: Record<string, number> | null };

/** A code as typed at Acuity's payment step. It is read from Acuity each time and never saved here. */
const codeOf = (c?: Pick<AcuityCode, "certificate"> | null) => String(c?.certificate ?? "").trim().toUpperCase();

/** One of the studio's answers to its gender question (src/lib/session-questions.ts). */
export const isGender = (v: unknown): v is string => GENDERS.includes(v as never);

/**
 * The answer to the gender question that the person behind an order gave on the Join page, from
 * their latest visit with one (same email, or same phone number). "" if they were never asked
 * (they joined in Acuity itself). Never stops an order being handled.
 */
async function genderGiven(o: Pick<AcuityOrder, "email" | "phone">): Promise<string> {
  const email = lower(o.email), tail = (v?: string) => digits(v).slice(-9);
  try {
    const theirs = (await Store.allJoins()).filter((v) => isGender(v.gender) && ((email && lower(v.email) === email) || (tail(v.phone).length === 9 && tail(v.phone) === tail(o.phone))));
    return theirs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]?.gender ?? "";
  } catch (e) {
    console.error("gender for order", e);
    return "";
  }
}

/** The memberships an order bought (nearly always one; Acuity's cart lets someone add another). */
const plansIn = (o: Pick<AcuityOrder, "products">) => [...new Set((o.products ?? []).map((p) => planFor(p.id)).filter((p): p is Plan => Boolean(p)))];
/** The membership an order bought, if it bought one. */
const membershipIn = (o: Pick<AcuityOrder, "products">) => plansIn(o)[0];

/**
 * A paid order: if it bought a membership, the member is saved with Acuity's id for their code (not the code), the member is
 * emailed their welcome (with the code, as Acuity has just given it) and the studio is told. Each once per order. `from`: the webhook, the Join page asking, or the morning check, which
 * only saves orders more than two days old (from before this began) without emailing.
 */
export async function handleOrder(id: number, from: "webhook" | "page" | "check", quietly = false): Promise<{ note: string; plan?: string; plans?: string[] }> {
  const done = await Store.getRow(`o#${id}`);
  if (done) return { note: "already handled", plan: done.plan, plans: done.plans ?? (done.plan ? [done.plan] : []) };
  const o = (await acuity(`orders/${id}`)) as AcuityOrder;
  if (!o?.id) throw new Error(`Acuity order ${id} not found`);
  const plans = plansIn(o);
  const now = Date.now();
  if (!plans.length) {
    await Store.putNew({ id: `o#${id}`, kind: "order", what: "other", at: new Date(now).toISOString() });
    return { note: "not a membership" };
  }
  // Unpaid: left for the webhook again, or the next check.
  if (o.status !== "paid") return { note: "not paid yet" };

  const codes = ((await acuity(`certificates?orderID=${id}`)) as AcuityCode[]).filter((c) => plans.some((p) => p.product === Number(c.productID)));
  // Acuity makes the code with the order; if one isn't there yet, a retry (500) finds it.
  if (plans.some((p) => !codes.some((c) => Number(c.productID) === p.product))) throw new Error(`no code yet for membership order ${id}`);

  const bought = orderTime(o.time);
  const joined = Number.isFinite(bought) ? Math.min(bought, now) : now;
  const quiet = quietly || (from === "check" && now - joined > 2 * DAY);
  const buyer = lower(o.email);
  // Their memberships already running, and (two in one order) the ones this order has just saved.
  const others = buyer ? (await Store.allMembers()).filter((m) => m.email === buyer && (m.status === "active" || m.status === "cancel-requested")) : [];
  // Asked on the Join page before payment, so it is there by now: kept with the membership, for their bookings.
  const gender = await genderGiven(o);

  for (const c of codes) {
    const plan = plans.find((p) => p.product === Number(c.productID))!;
    const m: Member = {
      id: `m#${c.id}`,
      kind: "member",
      certId: Number(c.id),
      orderId: id,
      product: plan.product,
      plan: plan.slug,
      firstName: text(o.firstName, 60),
      lastName: text(o.lastName, 60),
      email: lower(o.email),
      phone: text(o.phone, 30),
      ...(gender ? { gender } : {}),
      joinedAt: new Date(joined).toISOString(),
      minimumEnd: perthDay(joined + plan.weeks * WEEK),
      weeks: plan.weeks,
      weeksPaid: 1,
      expiration: text(c.expiration, 30),
      status: "active",
      updatedAt: new Date(now).toISOString(),
    };
    const code = codeOf(c);
    const made = await Store.putNew({ ...m, told: quiet, welcomed: quiet });
    const kept = made ? { ...m, told: quiet, welcomed: quiet } : await Store.getRow<Member & { told?: boolean; welcomed?: boolean }>(m.id);
    // The welcome carries their code, so it goes first; if it fails, the webhook is tried again.
    const hasEmail = EMAIL.test(m.email);
    // What the order came to, when it bought this membership alone ($0 with a full coupon).
    const total = Number(o.total);
    const paid = codes.length === 1 && o.total != null && o.total !== "" && Number.isFinite(total) ? money(total) : "";
    if (kept && !kept.welcomed) {
      if (hasEmail) await welcome(m, plan, paid, code);
      await Store.updateRow(m.id, { welcomed: true });
    }
    if (kept && !kept.told) {
      const again = others.filter((x) => x.id !== m.id);
      if (buyer && !others.some((x) => x.id === m.id)) others.push(m);
      await tellStudio(
        `New member: ${plan.name}, ${nameOf(m) || m.email}`,
        {
          title: `New ${plan.name} member`,
          intro: `${
            again.length
              ? `${nameOf(m) || "Someone"} has joined ${plan.name}. They are already a member (${again.map((x) => planOf(x)?.name ?? x.plan).join(", ")}), so check they meant to join twice.`
              : `${nameOf(m) || "Someone"} has joined ${plan.name} online${paid ? ` and paid ${paid} today` : ""}.`
          } ${hasEmail ? "We’ve emailed them their code and how the membership works." : "There’s no email on the order, so please give them their code yourself."}`,
          rows: memberRows(m, code),
          after: ["Acuity bills them every week until the membership is cancelled. Their sessions reset each week."],
          buttons: [[`${SITE()}/api/gift/unfinished/members`, "See your members"]],
        },
        m.email,
      );
      await Store.updateRow(m.id, { told: true });
    }
  }
  const slugs = plans.map((p) => p.slug);
  await Store.putNew({ id: `o#${id}`, kind: "order", what: "member", plan: slugs[0], plans: slugs, at: new Date(now).toISOString() });
  return { note: "member", plan: slugs[0], plans: slugs };
}

type AcuityBooking = { id: number; firstName?: string; lastName?: string; email?: string; certificate?: string | null; type?: string; datetime?: string; canceled?: boolean; appointmentTypeID?: number };

/** A booking made or moved with a membership code: the studio is told once if the person isn't the member (memberships aren't shared). */
export async function checkBooking(id: number): Promise<{ note: string }> {
  const a = (await acuity(`appointments/${id}`)) as AcuityBooking;
  const code = text(a.certificate, 40).toUpperCase();
  if (!code) return { note: "no code" };
  // Whose code it is: Acuity says (no code is kept here). Its list for this kind of session holds every code that can pay for one.
  // A coupon fills "certificate" too, and is in no such list.
  const list = (await acuity(a.appointmentTypeID ? `certificates?appointmentTypeID=${Number(a.appointmentTypeID)}` : "certificates")) as AcuityCode[];
  const theirs = (Array.isArray(list) ? list : []).find((c) => codeOf(c) === code);
  if (!theirs || !(planFor(Number(theirs.productID)) ?? Sq.planOfWeekProduct(Number(theirs.productID)))) return { note: "not a membership code" };
  // (A member paying on Square has a new code each week: an earlier week's is theirs as well.)
  const m = (await Store.allMembers()).find((x) => x.certId === Number(theirs.id) || Boolean(x.certIds?.includes(Number(theirs.id))));
  if (!m) return { note: "member not found" };
  const name = nameOf(a), email = lower(a.email);
  const nameMatches = sameName(name, nameOf(m));
  const emailMatches = email === m.email;
  if (nameMatches && emailMatches) return { note: "the member" };
  if (!(await Store.putNew({ id: `a#${id}`, kind: "booking", at: new Date().toISOString(), expires: seconds() + 400 * 86_400 }))) return { note: "already told" };
  const plan = planOf(m);
  const when = acuityTime(a.datetime, false);
  await tellStudio(
    `Membership code used by someone else: ${plan?.name ?? "membership"} of ${nameOf(m) || m.email}`,
    {
      title: "A membership code was used by someone else",
      intro: `A session was booked with ${nameOf(m) || "a member"}’s ${plan?.name ?? ""} membership code, but ${!nameMatches && !emailMatches ? "the name and email are" : !nameMatches ? "the name is" : "the email is"} not the member’s. Memberships are for the member only and can’t be shared.`,
      rows: [
        ["Booked by", name || "No name given"],
        ["Their email", email || "Not given"],
        ["Session", text(a.type, 80) || "A session"],
        ["When", Number.isFinite(when) ? new Date(when).toLocaleString("en-AU", { timeZone: PERTH, weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }) : "Not given"],
        ["Member", nameOf(m) || "No name given"],
        ["Member’s email", m.email],
        ["Code", code],
      ],
      after: ["If it’s the member booking under another name or email, nothing needs doing. If not, you can cancel the booking in Acuity."],
    },
    m.email,
  );
  return { note: "told the studio" };
}

/* ───────────────────────────── the morning check ───────────────────────────── */

/** How long the morning check reads members for, of the five minutes its run has: the rest is for what comes after them. */
export const MEMBERS_ROOM_MS = 170_000;
/**
 * Every morning. First the orders a webhook missed. Then each membership's code in Acuity:
 * its expiry moves on a week with each weekly payment. One whose expiry has passed (by a day:
 * Acuity takes the next payment as the week ends) without moving, or that is gone, has stopped:
 * a payment failed, or it was cancelled in Acuity.
 */
export async function checkMembers(now = Date.now(), room = MEMBERS_ROOM_MS) {
  const began = Date.now();
  const found = { orders: 0, members: 0, renewed: 0, stopped: 0, ended: 0, back: 0, reminded: 0, errors: 0 };
  // The first run saves the memberships bought before this began, without emailing the studio about them.
  const first = !(await Store.getRow("meta#start"));
  try {
    const orders = (await acuity("orders?max=50")) as AcuityOrder[];
    for (const o of Array.isArray(orders) ? orders : []) {
      if (!membershipIn(o) || o.status !== "paid" || (await Store.getRow(`o#${o.id}`))) continue;
      try {
        if ((await handleOrder(o.id, "check", first)).note === "member") found.orders++;
      } catch (e) {
        found.errors++;
        console.error("members: order", o.id, e);
      }
    }
  } catch (e) {
    found.errors++;
    console.error("members: orders", e);
  }

  if (first && !found.errors) await Store.putNew({ id: "meta#start", kind: "meta", at: new Date(now).toISOString() });

  const everyone = await Store.allMembers();
  // Members paying on Square have no subscription in Acuity to read: they are read from Square, below.
  const members = everyone.filter((m) => m.status !== "cancelled" && m.billing !== "square");
  // A code that is another membership's own is never this one's (one person can hold two of the same plan).
  const taken = new Set(everyone.map((m) => m.certId));
  const codes = new Map<number, AcuityCode[]>();
  for (const product of new Set(members.map((m) => m.product))) {
    try {
      const list = (await acuity(`certificates?productID=${product}`)) as AcuityCode[];
      codes.set(product, Array.isArray(list) ? list : []);
    } catch (e) {
      found.errors++;
      console.error("members: codes", product, e);
    }
  }

  for (const m of members) {
    const list = codes.get(m.product);
    if (!list) continue; // Acuity didn't answer for this product: nothing is decided today.
    found.members++;
    try {
      // The member's code, or (if Acuity gives a new code each week) their newest one for this membership.
      const own = list.find((c) => Number(c.id) === m.certId);
      const newer = list
        .filter((c) => !taken.has(Number(c.id)) && lower(c.email) === m.email && Number(c.productID) === m.product && acuityTime(c.expiration) > acuityTime(m.expiration))
        .sort((a, b) => acuityTime(b.expiration) - acuityTime(a.expiration))[0];
      const c = own && !(newer && acuityTime(newer.expiration) > acuityTime(own.expiration)) ? own : newer ?? own;
      const fields: Record<string, unknown> = { checkedAt: new Date(now).toISOString() };
      const was = acuityTime(m.expiration), is = c ? acuityTime(c.expiration) : NaN;
      const today = perthDay(now);
      // The payment a hold is to put off is the one now due.
      const duePaused = holdToMove(m) && perthDay(was) === m.holdFrom;
      if (c && Number.isFinite(is) && (!Number.isFinite(was) || is > was + DAY)) {
        if (duePaused && (today < m.holdFrom! || (perthDay(is) === m.holdResume && holdDays(m) !== 7))) {
          // The studio moved the payment date for the hold, and the code's expiry moved with it. Not a payment.
          fields.expiration = text(c.expiration, 30);
          fields.holdStudio = "moved";
        } else {
          // Payments have started again after a hold whose date Acuity never showed as moved: one payment, however long the gap.
          const resumed = duePaused && today >= m.holdResume!;
          // One week a payment; a membership that had stopped and began again paid one, however long the gap.
          const weeks = !Number.isFinite(was) ? 0 : m.status === "stopped" || resumed ? 1 : Math.max(1, Math.round((is - was) / WEEK));
          fields.weeksPaid = m.weeksPaid + weeks;
          fields.expiration = text(c.expiration, 30);
          if (weeks) found.renewed++;
          const paid = { ...m, weeksPaid: m.weeksPaid + weeks, expiration: text(c.expiration, 30) } as Member;
          if (resumed) fields.holdStudio = "moved";
          else if (weeks && duePaused) {
            // The payment the hold was to put off was taken all the same: the date wasn't changed in Acuity.
            fields.holdStudio = "charged";
            found.reminded++;
            await studioChargedOnHold({ ...paid, holdStudio: "charged" });
          }
          if (weeks && m.status === "cancel-requested") {
            if (m.cancelAt && paid.weeksPaid <= m.weeks) {
              // Notice given before the minimum term was finished: its payments are still due. After the last, it's time to cancel in Acuity.
              if (paid.weeksPaid === m.weeks && !m.cancelReminded) {
                fields.cancelReminded = true;
                found.reminded++;
                await studioCancelNow(paid, is);
              }
            } else {
              // They asked to cancel, and Acuity has charged another week: it wasn't cancelled there.
              found.reminded++;
              await studioStillToCancel(paid, is);
            }
          }
        }
      }
      // The email on the member's code in Acuity is the one that counts (the studio may correct it there).
      const theirs = lower(c?.email);
      if (c && EMAIL.test(theirs) && theirs !== m.email) fields.email = theirs;
      if (c && Number(c.id) !== m.certId) {
        fields.certId = Number(c.id);
      }
      const live = Boolean(c) && Number.isFinite(is) && is + DAY > now;
      const counted = { ...m, weeksPaid: Number(fields.weeksPaid ?? m.weeksPaid), expiration: String(fields.expiration ?? m.expiration), holdStudio: (fields.holdStudio ?? m.holdStudio) as Member["holdStudio"] } as Member;
      // On hold, no payment is due until the hold is over: the paid week running out is not a stop.
      const paused = Boolean(c) && m.status === "active" && Boolean(m.holdFrom && m.holdResume) && today >= m.holdFrom! && now < dayStart(m.holdResume!) + 2 * DAY;
      // Notice given early, and the minimum term's payments not all made: if it stops now, that is a stop, not the end they asked for.
      const owing = m.status === "cancel-requested" && Boolean(m.cancelAt) && counted.weeksPaid < m.weeks;

      if (live && m.status === "stopped") {
        // Started again in Acuity (the studio reactivated it, or the member updated their card).
        fields.status = "active";
        fields.stoppedAt = "";
        found.back++;
      } else if (!live && m.status === "cancel-requested" && !owing) {
        fields.status = "cancelled";
        fields.stoppedAt = new Date(now).toISOString();
        found.ended++;
        await memberEnded(counted);
      } else if (!live && !paused && (m.status === "active" || owing)) {
        fields.status = "stopped";
        fields.stoppedAt = new Date(now).toISOString();
        found.stopped++;
        await studioStopped(counted, c ? acuityTime(c.expiration) : NaN);
      }

      const status = String(fields.status ?? m.status);
      if (status === "active" && m.holdFrom && m.holdTo && m.holdResume) {
        // The payment before the hold has been taken, so the one now due is the one to put off: the studio can move it.
        if (m.holdStudio === "asked" && !fields.holdStudio && today < m.holdResume && (payDay(counted) === m.holdFrom || today >= addDays(m.holdFrom, -6))) {
          fields.holdStudio = "told";
          found.reminded++;
          await studioHoldNow(counted);
        }
        // Two days before it ends, the member is told when payments start again.
        if (!m.holdEndTold && today >= addDays(m.holdTo, -2) && today <= m.holdTo && EMAIL.test(m.email)) {
          fields.holdEndTold = true;
          await memberHoldEnding(counted);
        }
      }
      // The day before a cancelled membership's last week ends: one reminder to cancel it in Acuity, so it isn't charged again.
      const asked = perthDay(Date.parse(m.cancelRequestedAt ?? ""));
      if (status === "cancel-requested" && live && !m.cancelAt && !m.cancelReminded && !fields.cancelReminded && payDay(counted) && today >= addDays(payDay(counted), -1) && asked < today) {
        fields.cancelReminded = true;
        found.reminded++;
        await studioCancelNow(counted, acuityTime(counted.expiration));
      }
      fields.updatedAt = new Date(now).toISOString();
      await Store.updateRow(m.id, fields);
    } catch (e) {
      found.errors++;
      console.error("members: member", m.id, e);
    }
  }
  // The one read longest ago first: if this run is ever out of time, it isn't the same members left each morning.
  const onSquare = everyone.filter((x) => x.billing === "square" && x.status !== "cancelled").sort((x, y) => String(x.checkedAt ?? "").localeCompare(String(y.checkedAt ?? "")));
  for (const m of onSquare) {
    // The run is cut off after five minutes. Stopped here, the look for payment pages paid late and for memberships
    // with no member (below) is still reached, and somebody is told (the sweep reads each member as a payment falls due).
    if (Date.now() - began > room) {
      found.errors++;
      console.error("members: square, out of time with", onSquare.length - onSquare.indexOf(m), "of", onSquare.length, "members not read this morning");
      break;
    }
    found.members++;
    try {
      await Sq.syncMember(m, now, found);
    } catch (e) {
      found.errors++;
      console.error("members: square", m.id, e);
    }
  }
  // (Asks Square nothing unless memberships are paid there.)
  try {
    await Sq.strays(now, found);
  } catch (e) {
    found.errors++;
    console.error("members: square, memberships with no member", e);
  }
  // Sunday: next week opens to book, and each member is told once.
  try {
    await tellNewWeek(now);
  } catch (e) {
    found.errors++;
    console.error("members: next week's email", e);
  }
  console.log("members", JSON.stringify(found));
  return found;
}

/**
 * The day before a new week (Sunday morning, in the morning check): each running member is told,
 * once, that next week is open to book. Not one whose membership ends before it or who is on hold
 * for all of it. The week is marked as told before the email goes, so a second run never sends two.
 */
export async function tellNewWeek(now = Date.now()): Promise<number> {
  const next = bookWeeks(now).weeks[1];
  if (!next) return 0;
  const people = new Map<string, Member[]>();
  for (const m of await Store.allMembers()) {
    if (!isLive(m) || m.weekTold === next.from) continue;
    const ends = m.status === "cancel-requested" ? m.cancelAt || m.cancelEnds || payDay(m) : "";
    if (ends && ends <= next.from) continue;
    if (m.holdFrom && m.holdResume && m.holdFrom <= next.from && m.holdResume > next.to) continue;
    people.set(m.email, [...(people.get(m.email) ?? []), m]);
  }
  let told = 0;
  for (const [email, list] of people) {
    try {
      for (const m of list) await Store.updateRow(m.id, { weekTold: next.from });
      const plans = list.map((m) => planOf(m)).filter((p): p is Plan => Boolean(p));
      const each = [...new Set(plans.flatMap((p) => p.sessions.map((x) => `${x.each} × ${BOOKABLE.find((b) => b.id === x.id)?.name ?? x.id}`)))].join(", ");
      // The next weekly payment, when it falls inside next week: new sessions come with it.
      const pay = list.map((m) => payDay(m)).filter((d) => d > next.from && d <= next.to).sort()[0];
      await tellMember(
        email,
        "Next week is open: book your StretchFLEX sessions",
        {
          title: "Next week is open to book",
          intro: `Hi ${list.find((m) => m.firstName)?.firstName || "there"}, you can now book your sessions for next week: ${weekText(next)}.`,
          rows: [["Membership", plans.map((p) => p.name).join(", ") || "Membership"], ...(each ? ([["Each week", each]] as [string, string][]) : []), ["Next week", weekText(next)]],
          buttons: [[`${SITE()}${MEMBER_PAGE}`, "Book my sessions"]],
          after: [
            "Each week runs Monday to Sunday, and opens to book on the Sunday before. Unused sessions don’t carry over.",
            ...(pay ? [`New sessions arrive with each weekly payment. Your next one is on ${plainDay(pay)}.`] : []),
            "Questions? Call us on 0432 569 077 or email info@stretchflex.au.",
          ],
        },
        false,
      );
      told++;
    } catch (e) {
      console.error("members: next week's email", list[0]?.id, e);
    }
  }
  if (told) console.log("members: told next week is open", told);
  return told;
}

async function studioStopped(m: Member, ended: number) {
  const plan = planOf(m);
  const { left, amount } = owed(m);
  await tellStudio(
    `Membership stopped: ${plan?.name ?? "membership"}, ${nameOf(m) || m.email}`,
    {
      title: `${plan?.name ?? "A"} membership stopped`,
      intro: `Acuity has stopped ${nameOf(m) || "a member"}’s ${plan?.name ?? ""} membership${Number.isFinite(ended) ? ` (paid until ${longDay(ended)})` : ""}. Either a weekly payment failed (Acuity cancels a subscription when that happens) or it was cancelled in Acuity.`,
      rows: [
        ...memberRows(m),
        ["Weekly payments made", `${m.weeksPaid} of ${m.weeks} in the minimum term`],
        ...(left ? ([["Still owed", `${left} weekly payment${left === 1 ? "" : "s"}, ${money(amount)}`]] as [string, string][]) : []),
      ],
      after: [
        left
          ? "This is before the end of their minimum term. Please contact them. If a payment failed, send them their subscription page from Acuity so they can update their card (Subscribers, then the member, then Client’s Page), or reactivate it there yourself."
          : "Their minimum term was complete. If they didn’t mean to stop, send them their subscription page from Acuity so they can update their card (Subscribers, then the member, then Client’s Page), or reactivate it there yourself.",
      ],
    },
    m.email,
  );
}

async function studioStillToCancel(m: Member, paidUntil: number) {
  const plan = planOf(m);
  await tellStudio(
    `Still to cancel: ${plan?.name ?? "membership"}, ${nameOf(m) || m.email} was charged again`,
    {
      title: "A member who asked to cancel was charged again",
      intro: `${nameOf(m) || "A member"} asked to cancel their ${plan?.name ?? ""} membership${m.cancelRequestedAt ? ` on ${longDay(Date.parse(m.cancelRequestedAt))}` : ""}, but it is still running in Acuity, and Acuity has taken another weekly payment (paid until ${longDay(paidUntil)}).`,
      rows: [...memberRows(m), ["Weekly payments made", String(m.weeksPaid)]],
      after: [
        "Please cancel the subscription in Acuity now, so they aren’t charged again: Clients, then the client, then Subscriptions, then Cancel. You may also need to refund the payment taken after they asked.",
        "You’ll get this reminder each time Acuity charges them until it’s cancelled there.",
      ],
    },
    m.email,
  );
}

/** Time to cancel in Acuity: the last payment the member owes has been taken, or their last week is about to end. */
async function studioCancelNow(m: Member, paidUntil: number) {
  const plan = planOf(m);
  const ends = Number.isFinite(paidUntil) ? longDay(paidUntil) : "their week ends";
  await tellStudio(
    `Cancel now: ${plan?.name ?? "membership"}, ${nameOf(m) || m.email}`,
    {
      title: "Time to cancel a membership in Acuity",
      intro: `${nameOf(m) || "A member"} asked to cancel their ${plan?.name ?? ""} membership${m.cancelRequestedAt ? ` on ${longDay(Date.parse(m.cancelRequestedAt))}` : ""}. ${m.cancelAt ? "The last payment of their minimum term has now been taken." : "Their last week is about to end."} Please cancel the subscription in Acuity before ${ends}, so they aren’t charged again.`,
      rows: [...memberRows(m), ["Weekly payments made", `${m.weeksPaid} of ${m.weeks} in the minimum term`], ["Ends", ends]],
      after: ["In Acuity: Clients, then the client, then Subscriptions, then Cancel.", "If you’ve already cancelled it there, there’s nothing to do."],
    },
    m.email,
  );
}

/** A member row with its hold taken off. */
export const NO_HOLD = { holdFrom: "", holdTo: "", holdResume: "", holdAskedAt: "", holdStudio: "" as const, holdEndTold: false };
export const holdRange = (m: Member) => `${dayText(m.holdFrom)} to ${dayText(m.holdTo)}`;
/** Where the studio changes a subscription's next payment date. */
const IN_ACUITY = "In Acuity: Subscribers, then the member, then Next payment date.";

/** The payment before a hold has been taken: the next one can be moved now. */
async function studioHoldNow(m: Member) {
  const plan = planOf(m);
  await tellStudio(
    `Hold starts ${dayText(m.holdFrom)}: move ${nameOf(m) || m.email}’s payment date now`,
    {
      title: "Time to move a payment date for a hold",
      intro: `${nameOf(m) || "A member"}’s ${plan?.name ?? ""} membership goes on hold from ${holdRange(m)}. Their last payment before the hold has been taken, so please change their next payment date in Acuity now.`,
      rows: [
        ["Member", nameOf(m) || "No name given"],
        ["Email", m.email || "Not given"],
        ["Membership", plan ? `${plan.name}, ${plan.price} a week` : `Product ${m.product}`],
        ["On hold", holdRange(m)],
        ["Next payment now", dayText(m.holdFrom)],
        ["Change it to", dayText(m.holdResume)],
      ],
      after: [`${IN_ACUITY} If it isn’t changed before ${dayText(m.holdFrom)}, Acuity will charge them during their hold.`, "If you’ve already changed it, there’s nothing to do."],
    },
    m.email,
  );
}

async function studioChargedOnHold(m: Member) {
  const plan = planOf(m);
  await tellStudio(
    `Charged during a hold: ${plan?.name ?? "membership"}, ${nameOf(m) || m.email}`,
    {
      title: "A member on hold was charged",
      intro: `${nameOf(m) || "A member"}’s ${plan?.name ?? ""} membership is on hold from ${holdRange(m)}, but Acuity shows the payment due on ${dayText(m.holdFrom)} was taken: the next payment date wasn’t changed in time.`,
      rows: [...memberRows(m), ["On hold", holdRange(m)], ["Payments start again", dayText(m.holdResume)]],
      after: [
        `Please refund that payment in Acuity, then change the next payment date to ${dayText(m.holdResume)}, so they aren’t charged again during their hold. ${IN_ACUITY}`,
        "If you moved the date yourself and no payment was taken that day, there’s nothing to do.",
      ],
    },
    m.email,
  );
}

export async function memberHoldEnding(m: Member) {
  const plan = planOf(m);
  await tellMember(m.email, `Your StretchFLEX ${plan?.name ?? ""} hold ends soon`.replace(/\s+/g, " "), {
    title: "Your hold is ending",
    intro: `Hi ${m.firstName || "there"}, your ${plan?.name ?? "StretchFLEX"} membership comes off hold after ${dayText(m.holdTo)}. It starts again on ${dayText(m.holdResume)}, and your weekly payments start again that day.`,
    rows: [
      ["Membership", plan ? `${plan.name}, ${plan.price} a week` : "Membership"],
      ["Hold ends", dayText(m.holdTo)],
      ["Next payment", dayText(m.holdResume)],
    ],
    buttons: [[`${SITE()}${MEMBER_PAGE}`, "Member log in"]],
    after: ["Questions? Call us on 0432 569 077 or email info@stretchflex.au."],
  });
}

export async function memberEnded(m: Member) {
  if (!EMAIL.test(m.email)) return;
  const plan = planOf(m);
  await tellMember(m.email, `Your StretchFLEX ${plan?.name ?? ""} membership has ended`.replace(/\s+/g, " "), {
    title: "Your membership has ended",
    intro: `Hi ${m.firstName || "there"}, as you asked, your ${plan?.name ?? "StretchFLEX"} membership has now ended and you won’t be charged again. Thank you for being a member.`,
    after: ["You’re welcome back any time: book a session, or join again from our membership page. Questions? Call us on 0432 569 077 or email info@stretchflex.au."],
    buttons: [[`${SITE()}/membership`, "See memberships"]],
  });
}

/* ───────────────────────────── the Join page ───────────────────────────── */

/** Acuity has no order of that number: it answered 404, or with nothing (see handleOrder). */
const unknownOrder = (e: unknown) => (e as { status?: number } | null)?.status === 404 || /^Acuity order \d+ not found$/.test((e as Error | null)?.message ?? "");

let recentCheck = 0;
/**
 * Has this visit's membership been paid? With the order number Acuity's confirmation reported
 * (the usual way): that order, saved by the webhook or looked up now. Without it (the message
 * didn't come): a member of this plan who joined since the page began with the email this visit
 * typed on the Join page (`visit`: its id, as /membership-visit saved it). Never "someone joined
 * this plan just now": that welcomed whoever else had the same membership's cart open.
 */
export async function paidFor(planSlug: string, order: string, since: string, visit = "", onSquare = false): Promise<Result> {
  const plan = PLANS.find((p) => p.slug === planSlug);
  if (!plan) return bad(400, "no such membership");
  // Back from Square's payment page (./member-square.ts): only this visit's own page answers.
  if (onSquare) return ok({ paid: VISIT.test(visit) && (await Sq.paidOnSquare(plan.slug, visit)) });
  if (/^\d{1,12}$/.test(order)) {
    // The order number comes from the visitor's address bar. One Acuity doesn't have is their mistake (or a
    // probe), not a fault of ours: noted, without the alarm a console.error rings.
    const r = await handleOrder(Number(order), "page").catch((e) => ((unknownOrder(e) ? console.warn : console.error)("paid?", order, e), { note: "error", plans: [] as string[] }));
    return ok({ paid: (r.plans ?? []).includes(plan.slug) });
  }
  const from = Number(since);
  if (!Number.isFinite(from) || from < Date.now() - 2 * 3_600_000) return ok({ paid: false });
  const mine = VISIT.test(visit) ? await Store.getRow(`j#${visit}`) : null;
  const email = mine?.plan === plan.slug ? String(mine.email ?? "").trim().toLowerCase() : "";
  if (!EMAIL.test(email)) return ok({ paid: false });
  // An order the webhook hasn't brought yet: looked for at most every 20 seconds, whoever asks.
  if (Date.now() - recentCheck > 20_000) {
    recentCheck = Date.now();
    try {
      for (const o of ((await acuity("orders?max=10")) as AcuityOrder[]) ?? []) {
        if (membershipIn(o)?.slug === plan.slug && o.status === "paid" && !(await Store.getRow(`o#${o.id}`))) await handleOrder(o.id, "page").catch(() => {});
      }
    } catch {}
  }
  const joined = (await Store.allMembers()).filter((m) => m.plan === plan.slug && Date.parse(m.joinedAt) >= from - 60_000 && m.email.trim().toLowerCase() === email);
  return ok({ paid: joined.length > 0 });
}

/* ───────────────────────────── the member page ───────────────────────────── */

const cookieOf = (cookies: string) => cookies.split(/;\s*/).find((c) => c.startsWith(`${MEMBER_COOKIE}=`))?.slice(MEMBER_COOKIE.length + 1) ?? "";
/** Not readable by scripts, https only, and sent only with requests the site's own pages make (never from a link or a form on another site). */
const sessionCookie = (value: string, age: number) => `${MEMBER_COOKIE}=${value}; Path=${COOKIE_PATH}; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;

async function signedIn(cookies: string): Promise<string | null> {
  const key = cookieOf(cookies);
  if (!/^[\w-]{43}$/.test(key)) return null;
  const row = await Store.getRow(`s#${hash(key)}`);
  return row && Number(row.expires) > seconds() ? String(row.email) : null;
}

export const readJson = (raw: string): Record<string, unknown> => {
  try {
    const j = JSON.parse(raw || "{}");
    return j && typeof j === "object" ? j : {};
  } catch {
    return {};
  }
};

/** Everything under /api/gift/member. `ip` counts tries per visitor. */
export async function memberRoute(method: string, path: string, o: { raw: string; cookies: string; ip: string }): Promise<Result | null> {
  if (method === "POST" && path === "/code") {
    const email = lower(readJson(o.raw).email);
    if (!EMAIL.test(email)) return bad(400, "Check your email address.");
    if (!(await underLimit(o.ip, 10, "member-code")) || !(await underLimit(email, 5, "member-code-email"))) return bad(429, "Too many codes asked for. Please try again in an hour, or call us on 0432 569 077.");
    // The same answer for everyone, member or not.
    // (null: Acuity couldn't be asked.)
    const theirs = (await Store.allMembers()).some((m) => m.email === email) || (await hasBookings(email));
    if (theirs) {
      const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
      await Store.putRow({ id: `login#${email}`, kind: "login", hash: hash(`${email}:${code}`), tries: 0, expires: seconds() + CODE_MINUTES * 60 });
      await tellMember(
        email,
        `${code} is your StretchFLEX sign-in code`,
        {
          title: "Your sign-in code",
          big: { label: "Enter this code", value: code },
          intro: `Here is your code to sign in and see your StretchFLEX bookings. It works for ${CODE_MINUTES} minutes.`,
          after: ["Please don’t share this code with anyone. Didn’t ask for it? You can ignore this email: nobody can sign in without the code."],
          why: "You're receiving this because someone asked to sign in at stretchflex.au with this email address.",
        },
        false,
      );
    } else if (theirs === false) {
      // Not a client: nothing is sent. A code nobody can know is kept all the same, so typing one afterwards is
      // answered exactly as it is for a client ("that code isn't right"), and can't be used to find out who is one.
      // (Never when Acuity couldn't be asked: it would take the place of a code a client was emailed a moment ago.)
      await Store.putRow({ id: `login#${email}`, kind: "login", hash: hash(`${email}:${randomBytes(16).toString("hex")}`), tries: 0, expires: seconds() + CODE_MINUTES * 60 });
    }
    return ok({ sent: true });
  }

  if (method === "POST" && path === "/verify") {
    const body = readJson(o.raw);
    const email = lower(body.email);
    const code = String(body.code ?? "").replace(/\D/g, "").slice(0, 6);
    if (!EMAIL.test(email) || code.length !== 6) return bad(400, "Type the 6-digit code from the email.");
    if (!(await underLimit(o.ip, 30, "member-verify"))) return bad(429, "Too many tries. Please try again in an hour.");
    const row = await Store.getRow(`login#${email}`);
    if (!row || Number(row.expires) <= seconds()) return bad(400, "That code has expired. Ask for a new one.");
    // Tries sent in the same moment: the one that reached the limit has taken the code away, and the rest find it gone. Too many, not a fault.
    const tries = await Store.addTry(`login#${email}`).catch((e) => ((e as Error | null)?.name === "ConditionalCheckFailedException" ? Infinity : Promise.reject(e)));
    if (tries > CODE_TRIES) {
      await Store.deleteRow(`login#${email}`);
      return bad(400, "Too many wrong codes. Ask for a new one.");
    }
    const want = Buffer.from(String(row.hash)), got = Buffer.from(hash(`${email}:${code}`));
    if (want.length !== got.length || !timingSafeEqual(want, got)) {
      // In the log (not an alarm), so a run of guesses at one person's code can be seen. No address: a short mark of it.
      console.warn("member sign-in: a wrong code", hash(email).slice(0, 10), `try ${tries} of ${CODE_TRIES}`);
      return bad(400, "That code isn’t right. Check the email and try again.");
    }
    await Store.deleteRow(`login#${email}`);
    const key = randomBytes(32).toString("base64url");
    await Store.putRow({ id: `s#${hash(key)}`, kind: "session", email, expires: seconds() + SESSION_DAYS * 86_400 });
    return { ...ok(), cookies: [sessionCookie(key, SESSION_DAYS * 86_400)] };
  }

  if (method === "POST" && path === "/signout") {
    const key = cookieOf(o.cookies);
    if (/^[\w-]{43}$/.test(key)) await Store.deleteRow(`s#${hash(key)}`).catch(() => {});
    return { ...ok(), cookies: [sessionCookie("", 0)] };
  }

  if (method === "GET" && path === "/me") {
    const email = await signedIn(o.cookies);
    if (!email) return bad(401, "Please sign in.");
    if (!(await underLimit(o.ip, 600, "member-me"))) return bad(429, "Too many requests. Please try again soon.");
    return ok(await memberView(email));
  }

  if (method === "POST" && path === "/book") {
    const email = await signedIn(o.cookies);
    if (!email) return bad(401, "Please sign in.");
    if (!(await underLimit(o.ip, 30, "member-book")) || !(await underLimit(email, 15, "member-book-email"))) return bad(429, "Too many bookings tried. Please try again in an hour, or call us on 0432 569 077.");
    return memberBook(email, readJson(o.raw));
  }

  if (method === "POST" && (path === "/move" || path === "/unbook")) {
    const email = await signedIn(o.cookies);
    if (!email) return bad(401, "Please sign in.");
    if (!(await underLimit(o.ip, 30, "member-change")) || !(await underLimit(email, 15, "member-change-email"))) return bad(429, "Too many changes tried. Please try again in an hour, or call us on 0432 569 077.");
    return path === "/move" ? memberMove(email, readJson(o.raw)) : memberUnbook(email, readJson(o.raw));
  }

  if (method === "POST" && path === "/cancel") {
    const email = await signedIn(o.cookies);
    if (!email) return bad(401, "Please sign in.");
    if (!(await underLimit(o.ip, 20, "member-cancel"))) return bad(429, "Too many tries. Please call us on 0432 569 077.");
    const id = String(readJson(o.raw).id ?? "");
    const m = /^m#\d{1,12}$/.test(id) ? await Store.getRow<Member>(id) : null;
    // 422, not 404: CloudFront shows the site's own 404 page for a 404 (see notFound in ./handler.ts).
    if (!m || m.email !== email) return bad(422, "We couldn’t find that membership.");
    if (m.status === "cancel-requested") return ok(await memberView(email));
    if (m.status !== "active") return bad(400, "This membership has already ended.");
    // Cancelling opens once the last payment of the minimum term is made (the studio's rule, 28 December 2026).
    if (!termDone(m)) return bad(409, `You can cancel after your last minimum-term payment, on ${dayText(cancelFrom(m))}. Serious illness, injury or a permanent move? Call us on 0432 569 077.`);
    if (m.billing === "square") return Sq.memberCancel(m, email);
    const now = Date.now(), today = perthDay(now);
    const at = new Date(now).toISOString();
    const plan = planOf(m);
    // Notice can be given at any time. Before the minimum term is finished, the membership ends with the term.
    const early = !termDone(m, now);
    const lastPay = early ? cancelFrom(m) : "";
    const left = Math.max(0, m.weeks - m.weeksPaid);
    // On hold already: the week paid for is over, so it ends today.
    const held = !early && Boolean(m.holdFrom && m.holdResume) && today >= m.holdFrom! && today < m.holdResume!;
    const endDay = early ? addDays(lastPay, 7) : held ? today : payDay(m);
    const endsText = endDay ? dayText(endDay) : "the end of their current week";
    // A hold still to come is dropped: the membership ends before it would begin.
    const dropHold = !early && Boolean(m.holdFrom) && today < m.holdFrom!;
    const cancelBy = held ? dayText(m.holdResume) : endsText;
    await tellStudio(
      `Cancel membership: ${plan?.name ?? "membership"}, ${nameOf(m) || m.email}`,
      early
        ? {
            title: "A member asked to cancel at the end of their minimum term",
            intro: `${nameOf(m) || "A member"} asked to cancel their ${plan?.name ?? ""} membership from their member page. This is their written notice. Their minimum term isn’t finished: ${left} weekly payment${left === 1 ? "" : "s"} remain${left === 1 ? "s" : ""}, and the membership ends on ${endsText}.`,
            rows: [...memberRows(m), ["Weekly payments made", `${m.weeksPaid} of ${m.weeks}`], ["Asked", longDay(Date.parse(at))], ["Last payment", dayText(lastPay)], ["Ends", endsText]],
            after: [
              `Nothing to do yet: Acuity keeps taking their weekly payments until ${dayText(lastPay)}. After that payment, cancel the subscription in Acuity before ${endsText}, so they aren’t charged again: Clients, then the client, then Subscriptions, then Cancel. We’ll email you that morning.`,
              "We’ll email them when Acuity shows the membership has ended.",
            ],
          }
        : {
            title: "A member asked to cancel",
            intro: `${nameOf(m) || "A member"} asked to cancel their ${plan?.name ?? ""} membership from their member page. This is their written notice. Their minimum term is complete.${held ? ` They are on hold until ${dayText(m.holdTo)}, so it ends today.` : ""}`,
            rows: [...memberRows(m), ["Weekly payments made", String(m.weeksPaid)], ["Asked", longDay(Date.parse(at))], ["Ends", endsText]],
            after: [
              `Please cancel the subscription in Acuity before ${cancelBy}, so they aren’t charged again: Clients, then the client, then Subscriptions, then Cancel.${held ? "" : " They can use their sessions until then."}`,
              ...(dropHold ? [`Their hold from ${holdRange(m)} no longer applies.`] : []),
              "We’ll email them when Acuity shows the membership has ended.",
            ],
          },
      m.email,
    );
    // Saved only once the studio has been told: if that email fails, nothing is recorded and the member's next try sends it.
    await Store.updateRow(m.id, { status: "cancel-requested", cancelRequestedAt: at, cancelAt: early ? endDay : "", cancelReminded: false, updatedAt: at, ...(dropHold ? NO_HOLD : {}) });
    await tellMember(
      m.email,
      `Your StretchFLEX ${plan?.name ?? ""} cancellation`.replace(/\s+/g, " "),
      early
        ? {
            title: "We’ve got your cancellation",
            intro: `Hi ${m.firstName || "there"}, we’ve received your request to cancel your ${plan?.name ?? "StretchFLEX"} membership. It will end on ${endsText}, at the end of your minimum term.`,
            rows: [["Membership", plan ? `${plan.name}, ${plan.price} a week` : "Membership"], ["Weekly payments left", `${left}, the last on ${dayText(lastPay)}`], ["Ends", endsText]],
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
                : "Your membership ends at the end of your current week, and you won’t be charged after that. You can still use any sessions left this week.",
              "Changed your mind, or have a question? Call us on 0432 569 077 or email info@stretchflex.au.",
            ],
          },
    ).catch((e) => console.error("cancel email", e));
    return ok(await memberView(email));
  }

  // A hold: the member picks one of their own payment dates (7 days ahead or more) and how long. Acuity has
  // no pause, so the studio moves the next payment date there; this records it and tells both.
  if (method === "POST" && path === "/hold") {
    const email = await signedIn(o.cookies);
    if (!email) return bad(401, "Please sign in.");
    if (!(await underLimit(o.ip, 20, "member-hold"))) return bad(429, "Too many tries. Please call us on 0432 569 077.");
    const b = readJson(o.raw);
    const id = String(b.id ?? "");
    const m = /^m#\d{1,12}$/.test(id) ? await Store.getRow<Member>(id) : null;
    if (!m || m.email !== email) return bad(422, "We couldn’t find that membership.");
    if (m.billing === "square") return Sq.memberHold(m, email, b);
    if (m.status !== "active") return bad(400, m.status === "cancel-requested" ? "This membership is being cancelled, so it can’t go on hold." : "This membership isn’t running, so it can’t go on hold.");
    if (m.holdFrom) return bad(400, "Each membership includes one hold, and this one already has it.");
    const now = Date.now(), today = perthDay(now);
    const from = String(b.from ?? ""), days = Number(b.days);
    if (!HOLD_LENGTHS.includes(days)) return bad(400, "Choose how long your hold is: 1 to 4 weeks, or 30 days.");
    if (!holdStarts(acuityTime(m.expiration), now).includes(from)) return bad(400, `Choose one of your payment dates for your hold to start on. It needs 7 days’ notice, so the earliest is ${dayText(holdStarts(acuityTime(m.expiration), now)[0]) || "not known yet: please call us on 0432 569 077"}.`);
    const hold = { holdFrom: from, holdTo: addDays(from, days - 1), holdResume: addDays(from, days), holdAskedAt: new Date(now).toISOString(), holdStudio: (payDay(m) === from ? "told" : "asked") as Member["holdStudio"], holdEndTold: false };
    const held = { ...m, ...hold } as Member;
    const plan = planOf(m);
    const notice = Math.round((dayStart(from) - dayStart(today)) / DAY);
    await tellStudio(
      `Hold asked for: ${plan?.name ?? "membership"}, ${nameOf(m) || m.email}`,
      {
        title: "A member asked for a hold",
        intro: `${nameOf(m) || "A member"} asked to put their ${plan?.name ?? ""} membership on hold from ${holdRange(held)} (${days} days), from their member page. This is their written notice, ${notice} days ahead. Each membership includes one hold of up to 30 days.`,
        rows: [...memberRows(held), ["On hold", holdRange(held)], ["Payment to move", dayText(from)], ["Move it to", dayText(hold.holdResume)]],
        after: [
          hold.holdStudio === "told"
            ? `Please do this now: change their next payment date from ${dayText(from)} to ${dayText(hold.holdResume)}, so no payment is taken during the hold. ${IN_ACUITY}`
            : `Nothing to do yet: their payment on ${dayText(addDays(from, -7))} is taken as usual. After it, change their next payment date from ${dayText(from)} to ${dayText(hold.holdResume)}. ${IN_ACUITY} We’ll email you that morning.`,
          "Time on hold doesn’t count towards their minimum term: “Can cancel from” above already allows for it.",
        ],
      },
      m.email,
    );
    // Saved only once the studio has been told, as a cancellation is.
    await Store.updateRow(m.id, { ...hold, updatedAt: hold.holdAskedAt });
    await tellMember(m.email, `Your StretchFLEX ${plan?.name ?? ""} hold is booked`.replace(/\s+/g, " "), {
      title: "Your hold is booked",
      intro: `Hi ${m.firstName || "there"}, your ${plan?.name ?? "StretchFLEX"} membership will be on hold from ${holdRange(held)}. No payments are taken in that time.`,
      rows: [
        ["Membership", plan ? `${plan.name}, ${plan.price} a week` : "Membership"],
        ["On hold", holdRange(held)],
        ["Next payment after", dayText(hold.holdResume)],
        ["Minimum term", termDone(held, now) ? "" : `Now ends ${dayText(addDays(cancelFrom(held), 7))}`],
      ],
      buttons: [[`${SITE()}${MEMBER_PAGE}`, "Member log in"]],
      after: [
        "This is the one hold included with your membership. Time on hold doesn’t count towards your minimum term.",
        "Plans changed? You can cancel the hold from your member page until the day before it starts. Questions? Call us on 0432 569 077 or email info@stretchflex.au.",
      ],
    }).catch((e) => console.error("hold email", e));
    return ok(await memberView(email));
  }

  // A hold that hasn't started can be taken back: the membership carries on, and the hold isn't used up.
  if (method === "POST" && path === "/hold-cancel") {
    const email = await signedIn(o.cookies);
    if (!email) return bad(401, "Please sign in.");
    if (!(await underLimit(o.ip, 20, "member-hold"))) return bad(429, "Too many tries. Please call us on 0432 569 077.");
    const id = String(readJson(o.raw).id ?? "");
    const m = /^m#\d{1,12}$/.test(id) ? await Store.getRow<Member>(id) : null;
    if (!m || m.email !== email) return bad(422, "We couldn’t find that membership.");
    if (!m.holdFrom) return ok(await memberView(email));
    if (m.billing === "square") return Sq.memberHoldCancel(m, email);
    const now = Date.now();
    if (perthDay(now) >= m.holdFrom) return bad(400, "Your hold has already started. To change it, please call us on 0432 569 077.");
    const plan = planOf(m);
    await tellStudio(
      `Hold cancelled: ${plan?.name ?? "membership"}, ${nameOf(m) || m.email}`,
      {
        title: "A member cancelled their hold",
        intro: `${nameOf(m) || "A member"} cancelled the hold on their ${plan?.name ?? ""} membership (${holdRange(m)}) from their member page. Their weekly payments carry on as usual.`,
        rows: [["Member", nameOf(m) || "No name given"], ["Email", m.email || "Not given"], ["Membership", plan ? `${plan.name}, ${plan.price} a week` : `Product ${m.product}`], ["Hold cancelled", holdRange(m)]],
        after: [`If you’ve already changed their next payment date in Acuity, please change it back to ${dayText(m.holdFrom)}. ${IN_ACUITY} If you haven’t, there’s nothing to do.`],
      },
      m.email,
    );
    await Store.updateRow(m.id, { ...NO_HOLD, updatedAt: new Date(now).toISOString() });
    await tellMember(m.email, `Your StretchFLEX ${plan?.name ?? ""} hold is cancelled`.replace(/\s+/g, " "), {
      title: "Your hold is cancelled",
      intro: `Hi ${m.firstName || "there"}, the hold on your ${plan?.name ?? "StretchFLEX"} membership (${holdRange(m)}) is cancelled. Your membership and weekly payments carry on as usual.`,
      rows: [["Membership", plan ? `${plan.name}, ${plan.price} a week` : "Membership"], ["Next payment", dayText(payDay(m))]],
      after: ["Your one hold is still yours to use another time. Questions? Call us on 0432 569 077 or email info@stretchflex.au."],
    }).catch((e) => console.error("hold email", e));
    return ok(await memberView(email));
  }

  return null;
}

/** Online changes close this long before a session (the studio's policy, as ./my-bookings.ts). */
const CHANGE_CLOSES_MS = 24 * 3_600_000;
type AcuityAppointment = { id: number; datetime: string; email?: string; type?: string; calendar?: string; canceled?: boolean; certificate?: string | null; appointmentTypeID?: number; confirmationPage?: string; firstName?: string; lastName?: string; canClientCancel?: boolean; canClientReschedule?: boolean };
/** Acuity's email filter is exact (checked 23 December 2026), but an empty one returns everyone: only rows that carry this email are ever used. */
const theirOwn = (email: string) => (a: { email?: string }) => Boolean(email) && lower(a.email) === email;

/** Whether Acuity has a booking for this email, in the last year or to come: then they can sign in to see it. null: Acuity couldn't be asked. */
async function hasBookings(email: string, now = Date.now()): Promise<boolean | null> {
  try {
    const list = await acuity(`appointments?email=${encodeURIComponent(email)}&minDate=${perthDay(now - 365 * DAY)}&max=1&excludeForms=true`);
    return Array.isArray(list) && list.some(theirOwn(email));
  } catch (e) {
    console.error("member code: Acuity", e);
    return null;
  }
}

/** On hold on a day (Perth): from the hold's first day until payments start again. No sessions are booked for a day on hold. */
const heldOn = (m: Member, day: string) => Boolean(m.holdFrom && m.holdResume) && day >= m.holdFrom! && day < m.holdResume!;
/** The seven days of a week. */
const weekDays = (w: Week) => Array.from({ length: 7 }, (_, i) => addDays(w.from, i));
/** The day (Perth) a booking is on. */
const dayOf = (a: Pick<AcuityAppointment, "datetime">) => perthDay(slotAt(a.datetime));
/** The codes that are a person's memberships': this week's, earlier weeks', and any other Acuity lists under a membership of theirs. */
const codesOfMine = (mine: Member[], listed: AcuityCode[], found: Map<number, AcuityCode>) => {
  const products = new Set(mine.map((m) => m.product));
  return new Set([...mine.flatMap((m) => [m.certId, ...(m.certIds ?? [])]).map((id) => codeOf(found.get(id))), ...listed.filter((c) => products.has(Number(c.productID))).map((c) => codeOf(c))].filter(Boolean));
};
const paidBy = (a: Pick<AcuityAppointment, "certificate">, codes: Set<string>) => Boolean(a.certificate) && codes.has(String(a.certificate).trim().toUpperCase());
/** How many sessions of one kind a member has booked with their membership in a week (Monday to Sunday), leaving one booking out if asked. */
const bookedIn = (appts: AcuityAppointment[], codes: Set<string>, typeId: number, w: Week, except = 0) =>
  appts.filter((a) => !a.canceled && Number(a.id) !== except && Number(a.appointmentTypeID) === typeId && paidBy(a, codes) && dayOf(a) >= w.from && dayOf(a) <= w.to).length;

/** What the member page shows: each membership (newest first), live from Acuity, and their bookings. */
export async function memberView(email: string, now = Date.now()) {
  const mine = (await Store.allMembers()).filter((m) => m.email === email).sort((a, b) => b.joinedAt.localeCompare(a.joinedAt));
  const open = bookWeeks(now);
  const [codes, appts] = await Promise.all([
    acuity(`certificates?email=${encodeURIComponent(email)}`).then((r) => (Array.isArray(r) ? (r as AcuityCode[]).filter(theirOwn(email)) : [])).catch(() => null),
    acuity(`appointments?email=${encodeURIComponent(email)}&minDate=${perthDay(now - 60 * DAY)}&max=100&excludeForms=true`)
      .then((r) => (Array.isArray(r) ? (r as AcuityAppointment[]).filter(theirOwn(email)) : []))
      .catch(() => null),
  ]);
  // Each membership's code, live from Acuity by its id there (none is kept here). One that sits under another email in Acuity is asked for on its own.
  const found = new Map<number, AcuityCode>((codes ?? []).map((c) => [Number(c.id), c]));
  if (codes) {
    await Promise.all(
      mine
        .filter((m) => m.certId > 0 && !found.has(m.certId) && (m.status === "active" || m.status === "cancel-requested"))
        .map(async (m) => {
          try {
            const c = (await acuity(`certificates/${m.certId}`)) as AcuityCode;
            if (c?.id) found.set(Number(c.id), c);
          } catch (e) {
            console.error("member page: code", m.certId, e);
          }
        }),
    );
  }
  // (A member paying on Square has a new code each week: bookings made with an earlier week's are theirs too.)
  const myCodes = codesOfMine(mine, codes ?? [], found);
  // A member's name as they joined; anyone else's as Acuity has it on their bookings.
  const first = mine.find((m) => m.firstName)?.firstName ?? text(appts?.find((a) => a.firstName)?.firstName, 60);
  const last = mine.find((m) => m.lastName)?.lastName ?? text(appts?.find((a) => a.lastName)?.lastName, 60);
  return {
    email,
    firstName: first,
    /** As they joined: for their member card on the page. */
    name: `${first} ${last}`.trim(),
    /** For the "signed in" mark in the site's header: two letters, or the email's first if no name is known. */
    initials: ([...first][0] ?? "") + ([...last][0] ?? "") || ([...email][0] ?? ""),
    /** Their answer to the gender question when they joined, for the booking page (it picks their therapist from it); "" if never asked. */
    gender: mine.find((m) => isGender(m.gender))?.gender ?? "",
    acuityDown: codes === null || appts === null,
    /** The weeks open to book, Monday to Sunday: this one, and from its Sunday the next one too. */
    today: open.today,
    weeks: open.weeks.map((w, i) => {
      // On hold: the days no running membership of theirs can book. `onHold`: every day still to come in the week is one, so the week has nothing to book or show.
      const running = mine.filter(isLive);
      const held = running.length ? weekDays(w).filter((d) => running.every((m) => heldOn(m, d))) : [];
      const left = weekDays(w).filter((d) => d >= open.today);
      const onHold = left.length > 0 && left.every((d) => held.includes(d));
      const resume = onHold ? running.map((m) => m.holdResume ?? "").filter(Boolean).sort()[0] : "";
      return { from: w.from, to: w.to, name: i ? "Next week" : "This week", label: weekText(w), held, onHold, resume: resume ? plainDay(resume) : "" };
    }),
    /** The day next week opens to book; "" once it has. */
    nextOpens: open.weeks.length > 1 ? "" : plainDay(open.weeks[0].to),
    memberships: mine.map((m) => {
      const plan = planOf(m);
      const live = found.get(m.certId);
      // Paid on Square: the week is Square's (the day the next payment is due), not the end date of the week's code.
      const until = acuityTime(m.billing === "square" ? m.expiration : (live?.expiration ?? m.expiration));
      const done = termDone(m, now);
      return {
        id: m.id,
        plan: m.plan,
        name: plan?.name ?? "Membership",
        collection: plan?.collection ?? "",
        price: plan?.price ?? "",
        status: m.status,
        /** Read from Acuity just now; "" if it couldn't be (the member has it in their welcome email). */
        code: codeOf(live),
        /** Paid on Square: the code is a new one each paid week, and there is none in a week that isn't paid or is on hold. */
        weeklyCode: m.billing === "square",
        joined: longDay(Date.parse(m.joinedAt)),
        weeks: m.weeks,
        weeksPaid: m.weeksPaid,
        term: plan?.term ?? `${m.weeks} weeks`,
        termDone: done,
        cancelFrom: longDay(dayStart(cancelFrom(m))),
        /** A week after the last payment of the minimum term (the stored date, unless it stopped along the way). */
        minimumEnd: longDay(dayStart(cancelFrom(m)) + WEEK),
        /** The end of the week paid for: sessions reset and the next payment is taken then. */
        weekEnds: Number.isFinite(until) ? longDay(until) : "",
        cancelRequested: m.cancelRequestedAt ? longDay(Date.parse(m.cancelRequestedAt)) : "",
        /** Notice given before the term was finished: the day it ends, and the payments still to make. */
        cancelAt: m.status === "cancel-requested" && m.cancelAt ? dayText(m.cancelAt) : "",
        paymentsLeft: Math.max(0, m.weeks - m.weeksPaid),
        /** The next payment: after a hold, the day payments start again. */
        nextPayment: !Number.isFinite(until) ? "" : holdToMove(m) && perthDay(until) === m.holdFrom ? dayText(m.holdResume) : longDay(until),
        /** Their one hold, if asked for: booked (to come), on (now) or done. */
        hold:
          m.holdFrom && m.holdTo && m.holdResume
            ? { from: dayText(m.holdFrom), to: dayText(m.holdTo), resume: dayText(m.holdResume), state: perthDay(now) < m.holdFrom ? "booked" : perthDay(now) < m.holdResume ? "on" : "done", canCancel: m.status === "active" && perthDay(now) < m.holdFrom }
            : null,
        /** The payment dates a hold can start on (none: one is booked or used, or the membership isn't running). */
        holdStarts: m.status === "active" && !m.holdFrom ? holdStarts(acuityTime(m.expiration), now).map((d) => ({ day: d, label: dayText(d), ends: (m.billing === "square" ? Sq.HOLD_WEEKS : HOLD_LENGTHS).map((n) => ({ days: n, to: dayText(addDays(d, n - 1)), resume: dayText(addDays(d, n)) })) })) : [],
        sessions: (plan?.sessions ?? []).map((s) => {
          const session = BOOKABLE.find((b) => b.id === s.id);
          const left = session?.acuityId && live?.remainingCounts ? live.remainingCounts[String(session.acuityId)] : undefined;
          /** Booked with the membership in each open week (as `weeks` above): no more than `each` in a week. */
          const booked = open.weeks.map((w) => (session?.acuityId ? bookedIn(appts ?? [], myCodes, session.acuityId, w) : 0));
          return { id: s.id, name: session?.name ?? s.id, each: s.each, left: typeof left === "number" ? left : null, booked, href: session?.bookHref ?? "/book-your-session" };
        }),
      };
    }),
    bookings: (appts ?? [])
      .filter((a) => !a.canceled)
      .map((a) => {
        const at = Date.parse(a.datetime);
        const withCode = paidBy(a, myCodes);
        /** Still open to change online (the studio's policy: until 24 hours before). */
        const open24 = at - now > CHANGE_CLOSES_MS;
        return {
          id: a.id,
          /** The Perth day, and the session as the site names it ("" if it isn't one a member books here). */
          day: Number.isFinite(at) ? perthDay(at) : "",
          sessionId: BOOKABLE.find((b) => b.acuityId === Number(a.appointmentTypeID))?.id ?? "",
          when: Number.isFinite(at) ? new Date(at).toLocaleString("en-AU", { timeZone: PERTH, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "",
          at,
          session: text(a.type, 80),
          with: text(a.calendar, 60),
          withCode,
          past: at < now,
          /** Booked with the membership: its time is changed and it is cancelled on the member page itself, inside its own week (memberMove, memberUnbook). */
          move: withCode && open24 && a.canClientReschedule !== false,
          cancel: withCode && open24 && a.canClientCancel !== false,
          /** Acuity's own page for the booking, to reschedule or cancel it (as in the booking emails). */
          manage: !withCode && open24 && (a.canClientCancel !== false || a.canClientReschedule !== false) && /^https:\/\/[a-z0-9.-]*acuityscheduling\.com\//.test(String(a.confirmationPage ?? "")) ? String(a.confirmationPage) : "",
        };
      })
      .sort((a, b) => (a.past === b.past ? (a.past ? b.at - a.at : a.at - b.at) : a.past ? 1 : -1))
      .slice(0, 20),
  };
}

/* ───────────────────────────── a member books ───────────────────────────── */

const SLOT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{4}$/;
/** Acuity writes times as 2027-01-05T09:00:00+0800. */
const slotAt = (t: unknown) => Date.parse(String(t ?? "").replace(/([+-]\d{2})(\d{2})$/, "$1:$2"));
export const isLive = (m: Member) => m.status === "active" || m.status === "cancel-requested";

/** The calendars Acuity offers each session on (kept 10 minutes). A stretch session doesn't ask: its calendar is the therapist's. */
let offered: { read: number; by: Map<number, number[]> } | null = null;
async function calendarsFor(typeId: number): Promise<number[]> {
  if (!offered || Date.now() - offered.read > 600_000) {
    const list = (await acuity("appointment-types")) as unknown as { id: number; calendarIDs?: number[] }[];
    offered = { read: Date.now(), by: new Map((Array.isArray(list) ? list : []).map((t) => [Number(t.id), (t.calendarIDs ?? []).map(Number)])) };
  }
  return offered.by.get(typeId) ?? [];
}

/** The first of these calendars Acuity has this time free on; 0 if none has. */
async function freeOn(typeId: number, calendars: number[], time: string): Promise<number> {
  for (const c of calendars) {
    const free = (await acuity(`availability/times?appointmentTypeID=${typeId}&calendarID=${c}&date=${time.slice(0, 10)}&timezone=${encodeURIComponent(PERTH)}`)) as unknown as { time: string; slotsAvailable?: number }[];
    if (Array.isArray(free) && free.some((t) => t.time === time && (t.slotsAvailable ?? 1) > 0)) return c;
  }
  return 0;
}

/** A person's membership codes, read from Acuity now (as the member page reads them). null: Acuity couldn't be asked. */
async function theirCodes(email: string, mine: Member[]): Promise<Set<string> | null> {
  try {
    const list = (await acuity(`certificates?email=${encodeURIComponent(email)}`)) as unknown as AcuityCode[];
    const listed = (Array.isArray(list) ? list : []).filter(theirOwn(email));
    const found = new Map<number, AcuityCode>(listed.map((c) => [Number(c.id), c]));
    // One that sits under another email in Acuity is asked for on its own.
    for (const m of mine) if (m.certId > 0 && !found.has(m.certId)) await acuity(`certificates/${m.certId}`).then((c) => (c as AcuityCode)?.id && found.set(m.certId, c as AcuityCode)).catch(() => {});
    return codesOfMine(mine, listed, found);
  } catch (e) {
    console.error("member book: codes", e);
    return null;
  }
}

/**
 * A signed-in member books a session their membership pays for. The page sends the session and
 * the time and nothing else: the name, phone and email are the ones they joined with, the
 * therapist follows from the gender answer they gave then (the studio's rule, src/lib/therapist.ts),
 * and the membership code is read from Acuity here and handed straight back to Acuity with the
 * booking. So the code is never typed, never sent to the browser for this, and can't be used
 * here by anyone who isn't signed in as its member.
 *
 * It is booked the way a client books (not as the studio), so Acuity itself checks the time is
 * free and inside its notice rules, that the code pays for this session and that a session is
 * left this week. The booking is then an ordinary one in Acuity: its webhooks tell the notify
 * system, which sends the confirmation to the client and the studio as for any booking.
 */
export async function memberBook(email: string, input: Record<string, unknown>, now = Date.now()): Promise<Result> {
  const session = BOOKABLE.find((s) => s.id === input.session && s.acuityId);
  const time = String(input.time ?? "");
  if (!session || !SLOT.test(time) || !(slotAt(time) > now)) return bad(400, "Choose a session and a time.");
  const typeId = session.acuityId!;

  const mine = (await Store.allMembers()).filter((m) => m.email === email && isLive(m) && planOf(m)?.sessions.some((x) => x.id === session.id));
  if (!mine.length) return bad(422, `Your membership doesn’t include ${session.name}. You can book it on the booking page.`);

  // A stretch session: the therapist follows from the gender answer. Asked once here if they were never asked (joined in Acuity itself), and kept.
  const stretch = STRETCH_TYPES.includes(typeId);
  let gender = mine.find((m) => isGender(m.gender))?.gender ?? "";
  if (stretch && !gender) {
    if (!isGender(input.gender)) return { status: 400, body: { error: "One question before your first booking.", need: "gender" } };
    gender = input.gender;
    await Promise.all(mine.map((m) => Store.updateRow(m.id, { gender, updatedAt: new Date(now).toISOString() }).catch((e) => console.error("member book: gender", m.id, e))));
  }

  const day = perthDay(slotAt(time));
  // This week only, Monday to Sunday; next week opens on the Sunday before it.
  const open = bookWeeks(now);
  const week = open.weeks.find((w) => day >= w.from && day <= w.to);
  if (!week) return bad(409, open.weeks.length > 1 ? "You can book this week and next week only." : `You can book this week only. Next week opens on ${plainDay(open.weeks[0].to)}.`);
  // On hold that day: nothing is booked for it.
  const paying = mine.filter((m) => !heldOn(m, day));
  if (!paying.length) return bad(409, `Your membership is on hold on that day. You can book again from ${plainDay(mine.map((m) => m.holdResume ?? "").filter(Boolean).sort()[0] ?? day)}.`);
  let made: Record<string, any> | null = null;
  let inWeek: AcuityAppointment[] = [];
  try {
    // Their bookings in that week. One at this time already (a second tap, or a retry after a slow answer): the same booking, never a second one.
    const had = (await acuity(`appointments?email=${encodeURIComponent(email)}&minDate=${week.from}&maxDate=${week.to}&max=100&excludeForms=true`)) as unknown as AcuityAppointment[];
    inWeek = (Array.isArray(had) ? had : []).filter(theirOwn(email));
    made = inWeek.find((a) => !a.canceled && Number(a.appointmentTypeID) === typeId && slotAt(a.datetime) === slotAt(time)) ?? null;
  } catch (e) {
    console.error("member book: their bookings", e);
    return bad(503, "We couldn’t reach our booking system just now. Please try again in a moment.");
  }

  if (!made) {
    // No more in one week than the membership gives (2 of each kind), however many the code has left.
    const each = paying.reduce((n, m) => n + (planOf(m)?.sessions.find((x) => x.id === session.id)?.each ?? 0), 0);
    const codes = await theirCodes(email, mine);
    if (!codes) return bad(503, "We couldn’t reach our booking system just now. Please try again in a moment.");
    if (bookedIn(inWeek, codes, typeId, week) >= each)
      return bad(409, `You’ve booked ${each === 2 ? "both of your" : each === 1 ? "your" : `all ${each} of your`} session${each === 1 ? "" : "s"} for ${week === open.weeks[0] ? "this week" : "next week"}.${open.weeks.length > 1 ? "" : ` Next week opens on ${plainDay(week.to)}.`}`);

    // The code and the sessions left, live from Acuity: the first of their memberships that has one left.
    let pay: { m: Member; code: string } | null = null;
    let used = false, none = false;
    for (const m of paying) {
      // Paid on Square, and no code this week: on hold, or a weekly payment that hasn't been made.
      if (!m.certId) {
        none = true;
        continue;
      }
      try {
        const c = (await acuity(`certificates/${m.certId}`)) as AcuityCode;
        const left = c?.remainingCounts?.[String(typeId)];
        if (typeof left === "number" && left <= 0) used = true;
        else if (codeOf(c)) {
          pay = { m, code: codeOf(c) };
          break;
        }
      } catch (e) {
        console.error("member book: code", m.certId, e);
      }
    }
    if (!pay)
      return used
        ? bad(409, "You’ve booked all of this week’s sessions. New ones arrive with your next payment.")
        : none
          ? bad(409, "Your membership has no sessions to book right now. Questions? Call us on 0432 569 077.")
          : bad(503, "We couldn’t reach our booking system just now. Please try again in a moment.");

    let calendar = 0;
    try {
      calendar = await freeOn(typeId, stretch ? [therapistFor(gender).calendar] : await calendarsFor(typeId), time);
    } catch (e) {
      console.error("member book: times", e);
      return bad(503, "We couldn’t reach our booking system just now. Please try again in a moment.");
    }
    const GONE: Result = { status: 409, body: { error: "That time has just been taken. Please choose another.", gone: true } };
    if (!calendar) return GONE;

    try {
      made = await acuity("appointments", {
        method: "POST",
        body: {
          datetime: time,
          appointmentTypeID: typeId,
          calendarID: calendar,
          firstName: pay.m.firstName || "Member",
          lastName: pay.m.lastName || "-",
          email,
          timezone: PERTH,
          ...(pay.m.phone ? { phone: pay.m.phone } : {}),
          certificate: pay.code,
        },
      });
    } catch (e) {
      const said = String((e as Error).message ?? "");
      console.error("member book", pay.m.id, session.id, time, said.replace(pay.code, "(code)"));
      if (/not available|no longer available|not_available/i.test(said)) return GONE;
      if (/certificate|coupon|package/i.test(said)) return bad(409, "We couldn’t use your membership for this booking. Please call us on 0432 569 077 and we’ll book it for you.");
      return bad(502, "We couldn’t make your booking just now. Please try again, or call us on 0432 569 077.");
    }
    if (!made?.id) return bad(502, "We couldn’t make your booking just now. Please try again, or call us on 0432 569 077.");
    // As the booking page does once Acuity says a stretch booking is made: the answer goes onto the booking for the studio.
    if (stretch) await inTime(saveGender(JSON.stringify({ appointment: String(made.id), gender })), "Acuity", WRITE_MS).catch((e) => console.error("member book: gender onto booking", made?.id, e));
  }

  return ok({ booked: { appointment: String(made.id), name: session.name, time: SLOT.test(String(made.datetime)) ? String(made.datetime) : time, typeId }, ...(await memberView(email)) });
}

/**
 * A member's own booking, made with their membership, still open to change (until 24 hours before).
 * Read from Acuity by its number, and theirs only if it carries their email and one of their codes.
 */
async function theirBooking(email: string, input: Record<string, unknown>, now: number): Promise<{ a: AcuityAppointment & { calendarID?: number }; at: number; mine: Member[] } | Result> {
  const id = String(input.id ?? "");
  const NONE = bad(422, "We couldn’t find that booking.");
  if (!/^\d{1,12}$/.test(id)) return NONE;
  const mine = (await Store.allMembers()).filter((m) => m.email === email);
  let a: (AcuityAppointment & { calendarID?: number }) | null = null;
  try {
    a = (await acuity(`appointments/${id}`)) as unknown as AcuityAppointment & { calendarID?: number };
  } catch (e) {
    // (Acuity answers 403 for a number that isn't a booking of this studio's.)
    if ([403, 404].includes((e as { status?: number } | null)?.status ?? 0)) return NONE;
    console.error("member booking: read", id, e);
    return bad(503, "We couldn’t reach our booking system just now. Please try again in a moment.");
  }
  if (!a?.id || !theirOwn(email)(a) || a.canceled) return NONE;
  const codes = await theirCodes(email, mine);
  if (!codes) return bad(503, "We couldn’t reach our booking system just now. Please try again in a moment.");
  if (!paidBy(a, codes)) return NONE;
  const at = slotAt(a.datetime);
  if (!(at - now > CHANGE_CLOSES_MS)) return bad(409, "It’s less than 24 hours away, so changes are by phone: 0432 569 077.");
  return { a, at, mine };
}

/**
 * A member moves a session booked with their membership to another time, on the member page. Only
 * inside the week it is in (Monday to Sunday): a week's sessions stay in their week. Acuity moves
 * it as a client would, so it checks the time itself, and its webhook tells the notify system,
 * which emails the client and the studio as for any change.
 */
export async function memberMove(email: string, input: Record<string, unknown>, now = Date.now()): Promise<Result> {
  const time = String(input.time ?? "");
  if (!SLOT.test(time) || !(slotAt(time) > now)) return bad(400, "Choose a time.");
  const found = await theirBooking(email, input, now);
  if ("status" in found) return found;
  const { a, at, mine } = found;
  if (a.canClientReschedule === false) return bad(409, "This booking can’t be changed online. Please call us on 0432 569 077.");
  const week = weekOf(perthDay(at)), day = perthDay(slotAt(time));
  if (day < week.from || day > week.to) return bad(409, `You can move this session within its own week only: ${weekText(week)}.`);
  const running = mine.filter(isLive);
  if (running.length && running.every((m) => heldOn(m, day))) return bad(409, "Your membership is on hold on that day. Please choose a day before your hold.");
  if (slotAt(time) !== at) {
    const typeId = Number(a.appointmentTypeID);
    const GONE: Result = { status: 409, body: { error: "That time has just been taken. Please choose another.", gone: true } };
    let calendar = 0;
    try {
      // With the same therapist if they are free then; else whoever Acuity offers the session with.
      const own = Number(a.calendarID) || 0;
      calendar = await freeOn(typeId, STRETCH_TYPES.includes(typeId) ? (own ? [own] : []) : [...new Set([...(own ? [own] : []), ...(await calendarsFor(typeId))])], time);
    } catch (e) {
      console.error("member move: times", e);
      return bad(503, "We couldn’t reach our booking system just now. Please try again in a moment.");
    }
    if (!calendar) return GONE;
    try {
      await acuity(`appointments/${a.id}/reschedule`, { method: "PUT", body: { datetime: time, calendarID: calendar, timezone: PERTH } });
    } catch (e) {
      const said = String((e as Error).message ?? "");
      console.error("member move", a.id, time, said);
      if (/not available|no longer available|not_available/i.test(said)) return GONE;
      return bad(502, "We couldn’t change your booking just now. Please try again, or call us on 0432 569 077.");
    }
  }
  return ok({ moved: { appointment: String(a.id), time }, ...(await memberView(email)) });
}

/** A member cancels a session booked with their membership, on the member page (Acuity gives the session back to their week). */
export async function memberUnbook(email: string, input: Record<string, unknown>, now = Date.now()): Promise<Result> {
  const found = await theirBooking(email, input, now);
  if ("status" in found) return found;
  if (found.a.canClientCancel === false) return bad(409, "This booking can’t be cancelled online. Please call us on 0432 569 077.");
  try {
    await acuity(`appointments/${found.a.id}/cancel`, { method: "PUT", body: {} });
  } catch (e) {
    console.error("member unbook", found.a.id, String((e as Error).message ?? ""));
    return bad(502, "We couldn’t cancel your booking just now. Please try again, or call us on 0432 569 077.");
  }
  return ok(await memberView(email));
}

/* ───────────────────────────── the studio's list ───────────────────────────── */

/** The members for the studio's page (./members-view.ts), newest first. */
export async function studioMembers(now = Date.now()) {
  return (await Store.allMembers())
    .sort((a, b) => b.joinedAt.localeCompare(a.joinedAt))
    .map((m) => {
      const plan = planOf(m);
      const today = perthDay(now);
      return {
        ...m,
        planName: plan?.name ?? m.plan,
        price: plan?.price ?? "",
        weekly: plan?.weekly ?? 0,
        cancelFrom: cancelFrom(m),
        termDone: termDone(m, now),
        owed: owed(m),
        /** Their hold: booked (to come), on (now) or done; and whether the studio still has the payment date to move. */
        hold: m.holdFrom && m.holdTo && m.holdResume ? { from: m.holdFrom, to: m.holdTo, resume: m.holdResume, state: (today < m.holdFrom ? "booked" : today < m.holdResume ? "on" : "done") as "booked" | "on" | "done", toMove: holdToMove(m), canMove: m.holdStudio !== "asked", charged: m.holdStudio === "charged" } : null,
      };
    });
}
export type StudioMember = Awaited<ReturnType<typeof studioMembers>>[number];

/** A member's sessions, for the studio: what's left this week, and their bookings to come and last been. */
export type MemberSessions = {
  /** Their code, read from Acuity just now ("" if Acuity doesn't list it). */
  code: string;
  /** Each session the membership covers: how many a week, and how many are left this week (null if Acuity didn't say). */
  left: { name: string; each: number; left: number | null }[];
  next: { when: string; session: string; with: string; withCode: boolean }[];
  last: { when: string; session: string } | null;
};

/**
 * For the studio's Members page: each running membership's sessions left this week (the code's
 * count in Acuity) and its bookings (made with the code, or under the member's email), live
 * from Acuity: one call for the bookings of the last four weeks and to come, one for each
 * membership's codes. null if Acuity can't be reached.
 */
export async function memberSessions(members: Member[], now = Date.now()): Promise<Map<string, MemberSessions> | null> {
  const running = members.filter((m) => m.status === "active" || m.status === "cancel-requested");
  const found = new Map<string, MemberSessions>();
  if (!running.length) return found;
  try {
    const [appts, ...lists] = await Promise.all([
      acuity(`appointments?minDate=${perthDay(now - 28 * DAY)}&max=5000&excludeForms=true`),
      ...[...new Set(running.map((m) => m.product))].map((product) => acuity(`certificates?productID=${product}`)),
    ]);
    if (!Array.isArray(appts)) throw new Error("Acuity sent no list");
    const codes = lists.flatMap((l) => (Array.isArray(l) ? (l as AcuityCode[]) : []));
    const at = (a: AcuityAppointment) => Date.parse(a.datetime);
    const when = (ms: number) => new Date(ms).toLocaleString("en-AU", { timeZone: PERTH, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
    for (const m of running) {
      const code = codes.find((c) => Number(c.id) === m.certId);
      const theirCode = codeOf(code);
      const withCode = (a: AcuityAppointment) => Boolean(theirCode) && String(a.certificate ?? "").trim().toUpperCase() === theirCode;
      const theirs = (appts as AcuityAppointment[]).filter((a) => !a.canceled && Number.isFinite(at(a)) && (withCode(a) || theirOwn(m.email)(a)));
      const past = theirs.filter((a) => at(a) < now).sort((a, b) => at(b) - at(a))[0];
      found.set(m.id, {
        code: theirCode,
        left: (planOf(m)?.sessions ?? []).map((s) => {
          const session = BOOKABLE.find((b) => b.id === s.id);
          const left = session?.acuityId && code?.remainingCounts ? code.remainingCounts[String(session.acuityId)] : undefined;
          return { name: session?.name ?? s.id, each: s.each, left: typeof left === "number" ? left : null };
        }),
        next: theirs
          .filter((a) => at(a) >= now)
          .sort((a, b) => at(a) - at(b))
          .map((a) => ({ when: when(at(a)), session: text(a.type, 80), with: text(a.calendar, 60), withCode: withCode(a) })),
        last: past ? { when: when(at(past)), session: text(past.type, 80) } : null,
      });
    }
    return found;
  } catch (e) {
    console.error("members: sessions", e);
    return null;
  }
}

/* ───────────────────────────── visits to the Join page ───────────────────────────── */

/**
 * The steps of joining, numbered as src/lib/join-visit.ts. As on the booking page
 * (./unfinished-report.ts), the site asks the name, phone and email before Acuity, so people
 * who stop before paying can be contacted. `leg` is the place each takes in the dashboard's
 * "Where people leave" (its CSS: s1 to s4 on the website, s5 in Acuity).
 */
export const JOIN_STEPS = [
  { step: 1, name: "Membership and terms", where: "Your website", leg: "s1" },
  { step: 2, name: "Typing their details", where: "Your website", leg: "s2" },
  { step: 3, name: "Add to cart", where: "Acuity", leg: "s5" },
  { step: 4, name: "Payment", where: "Acuity", leg: "s5" },
] as const;
export const joinStepOf = (r: { step: number }) => JOIN_STEPS.find((s) => s.step === r.step) ?? JOIN_STEPS[0];
const VISIT = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const VISIT_DAYS = 365;
/** Someone this recent may still be joining. */
const QUIET_MINUTES = 30;

/**
 * POST /api/gift/membership-visit, from the Join page:
 *   { id, n, plan, step, device, firstName, lastName, phone, email, gender, source?, campaign? }  the visit as it is now: how far it got and what is typed (the latest `n` wins)
 *   { id, joined }                                                     it was paid for: Acuity's order id, or "page"
 * Nothing is read back here: the studio sees the list on its Members page, behind its sign-in.
 */
export async function saveJoinVisit(raw: string): Promise<Result> {
  const input = readJson(raw);
  const id = String(input.id ?? "");
  if (!VISIT.test(id)) return bad(400, "Bad request");
  const now = new Date().toISOString();
  if (input.joined !== undefined) {
    const order = String(input.joined);
    if (!/^(\d{1,12}|page)$/.test(order)) return bad(400, "Bad request");
    await Store.joinedVisit(`j#${id}`, order, now);
    return ok();
  }
  const plan = PLANS.find((p) => p.slug === input.plan);
  const step = Number(input.step), n = Number(input.n);
  if (!plan || !JOIN_STEPS.some((s) => s.step === step) || !Number.isSafeInteger(n) || n < 1) return bad(400, "Bad request");
  // Details are asked at step 2: nothing typed is kept from a visit that never got there.
  const typed = (v: unknown, max: number) => (step >= 2 ? text(v, max) : "");
  const source = tidyTag(input.source);
  await Store.saveJoin(
    `j#${id}`,
    {
      plan: plan.slug,
      step,
      device: input.device === "phone" ? "phone" : "computer",
      firstName: typed(input.firstName, 60),
      lastName: typed(input.lastName, 60),
      phone: typed(input.phone, 60),
      email: typed(input.email, 120),
      // Only one of the studio's own answers is kept.
      gender: step >= 2 && isGender(input.gender) ? input.gender : "",
      ...(source ? { source, campaign: tidyTag(input.campaign) } : {}),
      updatedAt: now,
      expires: seconds() + VISIT_DAYS * 86_400,
    },
    n,
  );
  return ok();
}

export const LEAD_TABS = { contact: "To contact", contacted: "Contacted", later: "Joined since" } as const;
export type LeadTab = keyof typeof LEAD_TABS;
export type Lead = Store.JoinVisit & { tab: LeadTab; /** Went as far as Square's payment page (memberships paid on Square). */ square?: boolean };
type Reach = { email?: string; phone?: string };
const samePerson = (a: Reach, b: Reach) =>
  Boolean((a.email && a.email.toLowerCase() === b.email?.toLowerCase()) || (digits(a.phone).length >= 8 && digits(a.phone) === digits(b.phone)));
const canReach = (r: Reach) => isEmail(r.email) || digits(r.phone).length >= 8;
/** The studio's own id for a visit, as the Members page's buttons send it back. */
export const isVisitId = (id: string) => /^j#/.test(id) && VISIT.test(id.slice(2));

/** Ticks someone off as contacted, or puts them back. */
export const contactedLead = (id: string, undo: boolean) => (isVisitId(id) ? Store.contactedJoin(id, undo ? "" : new Date().toISOString()) : Promise.resolve(false));
/** Deletes a visit and the details typed in it, for good. */
export const removeLead = (id: string) => (isVisitId(id) ? Store.removeJoin(id) : Promise.resolve(false));

type Joined = Pick<Member, "email" | "phone" | "plan" | "status" | "joinedAt">;
const joinedOn = (r: Store.JoinVisit, members: Joined[]) =>
  Boolean(r.joined) ||
  members.some((m) => {
    const gap = Date.parse(m.joinedAt) - Date.parse(r.updatedAt);
    return m.plan === r.plan && samePerson(m, r) && gap >= -10 * 60_000 && gap <= 60 * 60_000;
  });

/** Visits to the Join page for the Sources page (./unfinished-report.ts), with the tag of the link they came in by. Joined: the first week's price. Tests are left out. */
export async function joinSources(days: number, now = Date.now(), members: Joined[] = []) {
  const rows = (await Store.allJoins()).filter((r) => Number(r.expires) * 1000 > now && !isTest(r) && !isTestTag(r) && Date.parse(r.updatedAt) >= now - days * DAY);
  return rows.map((r) => {
    const booked = joinedOn(r, members);
    return { source: r.source ?? "", campaign: r.campaign ?? "", details: booked || Boolean(r.firstName || r.lastName || r.email || r.phone), booked, taken: booked ? (PLANS.find((p) => p.slug === r.plan)?.weekly ?? 0) : 0 };
  });
}

/**
 * The numbers for the Members page: visits, where they stopped, by membership, by device and over
 * time (shaped as the bookings report), and the people who typed their details and left
 * (as ./unfinished-report.ts lists its people): someone who comes back has several visits and only
 * the latest counts; not listed once a visit of theirs joined; someone who is a member now, however
 * they joined, is under "Joined since". Tests are left out of everything, as on the bookings pages
 * (a name with the word "test": every made-up person typed in while testing is named so).
 * `withTests`: a test site on a laptop only, where everyone is a test and has to show. The live
 * pages never pass it.
 */
export async function joinReport(days: number, now = Date.now(), members: Pick<Member, "email" | "phone" | "plan" | "status" | "joinedAt">[] = [], withTests = false) {
  const since = now - days * DAY;
  const rows = (await Store.allJoins()).filter((r) => Number(r.expires) * 1000 > now && (withTests || !isTest(r))).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const quiet = (r: Store.JoinVisit) => now - Date.parse(r.updatedAt) >= QUIET_MINUTES * 60_000;
  // Joined on this visit: the page said so, or a member with their email or phone joined that membership just then (the page's message never came).
  const done = (r: Store.JoinVisit) => joinedOn(r, members);
  const memberNow = (r: Store.JoinVisit) => members.some((m) => (m.status === "active" || m.status === "cancel-requested") && samePerson(m, r));

  // Memberships paid on Square: the visits that went as far as Square's payment page (read only when that is on).
  const atSquare = Sq.squareOn() ? new Set((await Store.allCheckouts()).map((q) => q.id.slice(2))) : null;
  const people: Lead[] = [];
  const seen: Store.JoinVisit[] = [];
  for (const r of rows) {
    const known = seen.some((s) => samePerson(s, r));
    seen.push(r);
    if (known || done(r) || !quiet(r) || Date.parse(r.updatedAt) < since || !canReach(r)) continue;
    people.push({ ...r, tab: memberNow(r) ? "later" : r.contacted && r.contacted >= r.updatedAt ? "contacted" : "contact", ...(atSquare?.has(r.id.slice(2)) ? { square: true } : {}) });
  }

  const visits = rows.filter((r) => Date.parse(r.updatedAt) >= since && (done(r) || quiet(r)));
  const joined = visits.filter(done).length;
  const reached = JOIN_STEPS.map(({ step }) => visits.filter((r) => done(r) || r.step >= step).length);
  const left = reached.map((n, i) => n - (reached[i + 1] ?? joined));
  const group = (of: (r: Store.JoinVisit) => string) =>
    [...new Set(visits.map(of))]
      .filter(Boolean)
      .map((name) => {
        const mine = visits.filter((r) => of(r) === name);
        return { name, visits: mine.length, booked: mine.filter(done).length };
      })
      .sort((a, b) => b.visits - a.visits);
  const span = days > 30 ? 7 : 1;
  const columns = Array.from({ length: Math.ceil(days / span) }, (_, i) => ({ from: now - (i + 1) * span * DAY, to: now - i * span * DAY, visits: 0, booked: 0 })).reverse();
  for (const r of visits) {
    const column = columns[columns.length - 1 - Math.floor((now - Date.parse(r.updatedAt)) / (span * DAY))];
    if (column) (column.visits++, done(r) && column.booked++);
  }
  return {
    people,
    /** The card is taken on Square's payment page, not in Acuity. */
    square: Boolean(atSquare),
    count: (tab: LeadTab) => people.filter((p) => p.tab === tab).length,
    /** What the people still to contact would pay each week between them. */
    worth: people.filter((p) => p.tab === "contact").reduce((sum, r) => sum + (PLANS.find((p) => p.slug === r.plan)?.weekly ?? 0), 0),
    visits: visits.length,
    joined,
    reached,
    left,
    columns,
    span,
    plans: group((r) => PLANS.find((p) => p.slug === r.plan)?.name ?? ""),
    devices: group((r) => (r.device === "phone" ? "Phone" : "Computer")),
  };
}
export type JoinReport = Awaited<ReturnType<typeof joinReport>>;

/** A visit that ended longer ago than this is not emailed about (the first run after going live mustn't send a backlog). */
const ALERT_WITHIN = DAY;

/**
 * The studio's email about someone who typed their details on the Join page and left without
 * paying. Sent once for a visit, at the moment the Members page starts listing them under
 * "To contact" (QUIET_MINUTES after they stop), with the person as Reply-To. Run by the
 * 10-minute sweep (./handler.ts). Tests, people who can't be reached, people who went on to join
 * and members are never in it (joinReport). `withTests`: a test site on a laptop only.
 */
export async function alertJoins(now = Date.now(), withTests = false): Promise<{ told: number }> {
  const report = await joinReport(2, now, await Store.allMembers(), withTests);
  let told = 0;
  for (const p of report.people) {
    if (p.tab !== "contact" || p.alerted || now - Date.parse(p.updatedAt) > ALERT_WITHIN) continue;
    // No more than ten in one run (every 10 minutes): the rest go with the next ones. That many at once is somebody
    // sending made-up visits, and this address is public: the studio's inbox isn't theirs to fill.
    if (told >= 10) {
      console.warn("join visits: ten emails sent in this run, the rest wait for the next one");
      break;
    }
    // Marked first, so two runs can't both send; unmarked again if the email doesn't go, for the next run.
    if (!(await Store.alertedJoin(p.id, new Date(now).toISOString()))) continue;
    try {
      const plan = PLANS.find((x) => x.slug === p.plan), at = joinStepOf(p), name = nameOf(p);
      const where = at.where !== "Acuity" ? "on your website" : (await Sq.wentToSquare(p.id.slice(2))) ? "on Square’s payment page" : "in Acuity";
      await tellStudio(
        `Didn’t finish joining: ${plan?.name ?? "a membership"}, ${name || p.email || p.phone}`,
        {
          title: "Someone didn’t finish joining",
          intro: `${name || "Someone"} started joining ${plan?.name ?? "a membership"} online and stopped at “${at.name}”. They haven’t paid. Their details are below if you’d like to help them finish.`,
          rows: [
            ["Name", name || "No name given"],
            ["Email", p.email || "Not given"],
            ["Phone", p.phone || "Not given"],
            ["Membership", plan ? `${plan.name}, ${plan.price} a week` : "Not chosen"],
            ["Got as far as", `${at.name} (${where}, step ${at.step} of ${JOIN_STEPS.length})`],
            ["Last seen", new Date(Date.parse(p.updatedAt)).toLocaleString("en-AU", { timeZone: PERTH, weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })],
          ],
          buttons: [[`${SITE()}/api/gift/unfinished/members#joining`, "See who didn’t finish joining"]],
          after: ["You get this once for each visit, 30 minutes after they stop. When you’ve spoken to them, mark them as contacted on your Members page."],
        },
        p.email,
      );
      told++;
    } catch (e) {
      await Store.alertedJoin(p.id, "").catch(() => {});
      console.error("join alert", p.id, e);
    }
  }
  return { told };
}
