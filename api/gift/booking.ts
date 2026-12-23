// Sessions booked and paid for on the site, so the payment can be Apple Pay,
// Google Pay or Afterpay through Square's checkout. (Acuity's own checkout
// only passes cards to Square.)
//
//   GET  /api/gift/book-days    ?s=<session>&m=YYYY-MM     → { days: ["2026-12-15", …] }
//   GET  /api/gift/book-times   ?s=<session>&d=YYYY-MM-DD  → { times: ["2026-12-15T09:00:00+0800", …] }
//   GET  /api/gift/book-check   ?s=<session>&t=<time>      → { free: true | false | null }
//   POST /api/gift/book-start   { session, time, firstName, lastName, phone, email, replaces? } → { url, b, t }
//   GET  /api/gift/book-status  ?b=&t= → { state, name, time, typeId, appointment?, pay? }
//
// The calendar stays Acuity's. Free times are read from it; while the client
// pays, the time is kept with a blocked-off time on the therapist's calendar
// (no emails, nothing for the studio to do); once Square shows the payment,
// the block becomes a real booking, which Acuity confirms by email as usual.
// A time that isn't paid for within HOLD_MINUTES is released, and its Square
// link is deleted so it can't be paid late. The sweep (every 10 minutes)
// finishes anything a closed tab left behind.
import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { BOOKABLE } from "../../src/content/site";
import { ACUITY_EXPERIENCE_PRODUCTS } from "../../src/lib/gift/catalog";
import { STRETCH_TYPES } from "../../src/lib/session-questions";
import { therapistById, type Therapist } from "../../src/lib/therapist";
import {
  acuity, acuityCertificate, dropLock, getBooking, openBookings, putNewBooking, sendMail, square, squareLocation, squareOrderPaid, takeLock, updateBooking,
  type Booking,
} from "./services";

const HOLD_MINUTES = 30;
const PERTH = "Australia/Perth";
const STUDIO = process.env.STUDIO_EMAIL || "info@stretchflex.au";
const SITE = () => process.env.SITE_ORIGIN ?? "https://stretchflex.au";

/**
 * The private Acuity product (one session of that type) a paid booking is
 * settled with, so Acuity shows it as paid. Seven sessions use the product
 * their gift certificates use ("Gift: …"); the other two have one made for
 * this ("Paid online: …"), since Acuity can't make a package for "any one
 * session". A session without a product would be booked unpaid in Acuity with
 * "PAID ONLINE" in its notes.
 */
const PAID_WITH: Record<string, number> = { ...ACUITY_EXPERIENCE_PRODUCTS, "revive-intro": 2348392, "led-red-light-therapy": 2348394 };

type Result = { status: number; body: Record<string, unknown> };
const ok = (body: Record<string, unknown> = {}): Result => ({ status: 200, body });
const no = (status: number, error: string): Result => ({ status, body: { error } });
const CALL = "Please call us on 0432 569 077.";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const clean = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const EMAIL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{4}$/;
const CODE = /^BK[A-Z0-9]{10}$/;
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const newCode = () => "BK" + Array.from({ length: 10 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

/** Acuity writes times as 2026-12-15T09:00:00+0800. Perth is always +08:00. */
const at = (time: string) => new Date(time.replace(/([+-]\d{2})(\d{2})$/, "$1:$2")).getTime();
const acuityTime = (ms: number) => new Date(ms + 8 * 3_600_000).toISOString().slice(0, 19) + "+0800";
const spoken = (time: string) =>
  new Date(at(time)).toLocaleString("en-AU", { timeZone: PERTH, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

const sessionOf = (id: unknown) => BOOKABLE.find((s) => s.id === id && s.acuityId);

/* ───────────────────────────── free times ───────────────────────────── */

type TypeInfo = { calendars: number[]; minutes: number; before: number; after: number; price: number | null };
let types: { read: number; all: Map<number, TypeInfo> } | null = null;

/** Which calendars offer a session and how long it takes, from Acuity (kept 10 minutes). */
async function typeInfo(typeId: number): Promise<TypeInfo | null> {
  if (!types || Date.now() - types.read > 600_000) {
    const list = (await acuity("appointment-types")) as unknown as any[];
    types = {
      read: Date.now(),
      all: new Map(
        list.map((t) => [
          Number(t.id),
          {
            calendars: (t.calendarIDs ?? []).map(Number),
            minutes: Number(t.duration) || 30,
            before: Number(t.paddingBefore) || 0,
            after: Number(t.paddingAfter) || 0,
            price: Number(t.price) > 0 ? Number(t.price) : null,
          },
        ]),
      ),
    };
  }
  return types.all.get(typeId) ?? null;
}

/**
 * What each session costs in Acuity today, by the site's session id (kept 10
 * minutes with the rest of typeInfo). Pages that work prices out from these
 * (the Goodlife partnership's member rates) read it, so a price changed in
 * Acuity shows there without a new build.
 */
export async function sessionPrices(): Promise<{ status: number; body: { prices: Record<string, number> } }> {
  const prices: Record<string, number> = {};
  for (const session of BOOKABLE) {
    const info = session.acuityId ? await typeInfo(session.acuityId) : null;
    if (info?.price) prices[session.id] = info.price;
  }
  return { status: 200, body: { prices } };
}

const kept = new Map<string, { read: number; value: unknown }>();
/** A short memory for what Acuity said, so a busy minute doesn't ask it the same thing over and over. */
async function remember<T>(key: string, seconds: number, read: () => Promise<T>): Promise<T> {
  const hit = kept.get(key);
  if (hit && Date.now() - hit.read < seconds * 1000) return hit.value as T;
  const value = await read();
  if (kept.size > 300) kept.clear();
  kept.set(key, { read: Date.now(), value });
  return value;
}

/** The calendars to look at: every one that offers the session, or only the chosen therapist's. */
const calendarsOf = (info: TypeInfo | null, only?: Therapist | null) => (info?.calendars ?? []).filter((c) => !only || c === only.calendar);

/** Each free time on a day, with the calendars (therapists) free then. */
async function timesOn(typeId: number, date: string, only?: Therapist | null): Promise<Map<string, number[]>> {
  const info = await typeInfo(typeId);
  const out = new Map<string, number[]>();
  await Promise.all(
    calendarsOf(info, only).map(async (calendar) => {
      try {
        const list = (await acuity(
          `availability/times?appointmentTypeID=${typeId}&calendarID=${calendar}&date=${date}&timezone=${encodeURIComponent(PERTH)}`,
        )) as unknown as any[];
        for (const t of list) if (TIME.test(t.time) && (t.slotsAvailable ?? 1) > 0) out.set(t.time, [...(out.get(t.time) ?? []), calendar]);
      } catch (e) {
        console.error("times", typeId, calendar, date, e);
      }
    }),
  );
  return out;
}

async function daysIn(typeId: number, month: string, only?: Therapist | null): Promise<string[]> {
  const info = await typeInfo(typeId);
  const days = new Set<string>();
  await Promise.all(
    calendarsOf(info, only).map(async (calendar) => {
      try {
        const list = (await acuity(
          `availability/dates?appointmentTypeID=${typeId}&calendarID=${calendar}&month=${month}&timezone=${encodeURIComponent(PERTH)}`,
        )) as unknown as any[];
        for (const d of list) if (/^\d{4}-\d{2}-\d{2}$/.test(d.date)) days.add(d.date);
      } catch (e) {
        console.error("days", typeId, calendar, month, e);
      }
    }),
  );
  return [...days].sort();
}

/**
 * A stretch session's times are one therapist's (?c=biljana or ?c=ray, from the
 * gender question): women see only Biljana's free times, everyone else only
 * Ray's. Without c, a stretch session has no times, so nobody can be given the
 * wrong one; other sessions (light, De-Compression) need no c.
 */
const whoFor = (session: { acuityId?: number }, c: unknown): Therapist | null | false => {
  const stretch = STRETCH_TYPES.includes(session.acuityId!);
  const who = therapistById(c);
  return stretch ? who ?? false : null;
};

export async function bookDays(sessionId: string | null, month: string | null, c?: string | null): Promise<Result> {
  const session = sessionOf(sessionId);
  if (!session || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month ?? "")) return no(400, "Bad request");
  const who = whoFor(session, c);
  if (who === false) return no(400, "Choose your therapist first.");
  return ok({ days: await remember(`days ${session.acuityId} ${month} ${who?.id ?? ""}`, 60, () => daysIn(session.acuityId!, month!, who)) });
}

export async function bookTimes(sessionId: string | null, date: string | null, c?: string | null): Promise<Result> {
  const session = sessionOf(sessionId);
  if (!session || !/^\d{4}-\d{2}-\d{2}$/.test(date ?? "")) return no(400, "Bad request");
  const who = whoFor(session, c);
  if (who === false) return no(400, "Choose your therapist first.");
  const times = await remember(`times ${session.acuityId} ${date} ${who?.id ?? ""}`, 20, async () =>
    [...(await timesOn(session.acuityId!, date!, who)).keys()].sort((a, b) => at(a) - at(b)),
  );
  return ok({ times });
}

/**
 * Is one time still free, read from Acuity now (not from the 20-second memory above)? Asked as the
 * client leaves the details step for Acuity, so a time someone else booked, or the therapist blocked,
 * while they typed is caught on the site rather than on Acuity's page. Acuity leaves out times inside
 * its minimum notice too. null if Acuity can't be asked: the client goes on, and Acuity checks again
 * before it takes payment.
 */
export async function bookCheck(sessionId: string | null, time: string | null, c?: string | null): Promise<Result> {
  const session = sessionOf(sessionId);
  if (!session || !TIME.test(time ?? "")) return no(400, "Bad request");
  const who = whoFor(session, c);
  if (who === false) return no(400, "Choose your therapist first.");
  // Acuity writes times in Perth time, so the date is the first ten characters.
  const date = time!.slice(0, 10);
  try {
    const info = await typeInfo(session.acuityId!);
    const lists = await Promise.all(
      calendarsOf(info, who).map((calendar) =>
        acuity(`availability/times?appointmentTypeID=${session.acuityId}&calendarID=${calendar}&date=${date}&timezone=${encodeURIComponent(PERTH)}`),
      ),
    );
    const free = lists.some((list) => Array.isArray(list) && (list as any[]).some((t) => t.time === time && (t.slotsAvailable ?? 1) > 0));
    // Gone: the picker shouldn't offer it again from its memory.
    if (!free) kept.delete(`times ${session.acuityId} ${date} ${who?.id ?? ""}`);
    return ok({ free });
  } catch (e) {
    console.error("check time", session.id, time, e);
    return ok({ free: null });
  }
}

/* ───────────────────────────── keeping a time and paying ───────────────────────────── */

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

async function mine(code: unknown, token: unknown): Promise<Booking | null> {
  if (typeof code !== "string" || typeof token !== "string" || !CODE.test(code) || !token) return null;
  const b = await getBooking(code);
  return b && typeof b.token === "string" && same(b.token, token) ? b : null;
}

async function paymentLink(b: Booking) {
  const location = await squareLocation();
  const body = (wallets: boolean) => ({
    idempotency_key: wallets ? b.code : `${b.code}-card`,
    order: {
      location_id: location,
      reference_id: b.code,
      line_items: [{ name: `${b.name}, ${spoken(b.time)}`, quantity: "1", base_price_money: { amount: Math.round(b.price * 100), currency: "AUD" } }],
      metadata: { site: "stretchflex-booking", booking: b.code },
    },
    checkout_options: {
      redirect_url: `${SITE()}/book-your-session?session=${b.session}&b=${b.code}&t=${b.token}`,
      ask_for_shipping_address: false,
      merchant_support_email: STUDIO,
      ...(wallets ? { accepted_payment_methods: { apple_pay: true, google_pay: true, afterpay_clearpay: true } } : {}),
    },
    pre_populated_data: { buyer_email: b.email },
    payment_note: `StretchFLEX booking ${b.code}`,
  });
  try {
    return (await square("online-checkout/payment-links", body(true))).payment_link;
  } catch (e) {
    // Rather a card-only checkout than none.
    console.error("payment link with wallets", b.code, e);
    return (await square("online-checkout/payment-links", body(false))).payment_link;
  }
}

/** Gives a kept time back: no more paying for it, and the calendar is free again. If it was paid at the last moment, it is booked instead. */
async function release(b: Booking, why: string): Promise<Booking> {
  if (b.squareLink) await square(`online-checkout/payment-links/${b.squareLink}`, undefined, "DELETE").catch((e) => console.error("delete link", b.code, e));
  if (b.squareOrder && (await squareOrderPaid(b.squareOrder).catch(() => false))) return place(b);
  if (!(await updateBooking(b.code, { status: "expired" }, "held", why))) return (await getBooking(b.code)) ?? b;
  if (b.blockId) await acuity(`blocks/${b.blockId}`, { method: "DELETE", body: undefined }).catch((e) => console.error("delete block", b.code, e));
  return { ...b, status: "expired" };
}

export async function startBooking(raw: string): Promise<Result> {
  let input: Record<string, unknown>;
  try {
    input = JSON.parse(raw);
  } catch {
    return no(400, "Bad request");
  }
  const session = sessionOf(input.session);
  const time = String(input.time ?? "");
  const firstName = clean(input.firstName, 60);
  const lastName = clean(input.lastName, 60);
  const email = clean(input.email, 120).toLowerCase();
  const phone = clean(input.phone, 24).replace(/[^\d+ ()-]/g, "");
  if (!session || !TIME.test(time) || !(at(time) > Date.now())) return no(400, "Choose a session and a time.");
  const errors: string[] = [];
  if (!firstName) errors.push("Add your first name.");
  if (!lastName) errors.push("Add your last name.");
  if (!EMAIL.test(email)) errors.push("Check your email address.");
  if (errors.length) return no(400, errors.join(" "));

  const typeId = session.acuityId!;
  const info = await typeInfo(typeId);
  if (!info?.calendars.length) throw new Error(`Acuity has no calendar for type ${typeId}`);

  // Changing their mind: the time they kept before is free again first.
  const old = input.replaces as { b?: unknown; t?: unknown } | undefined;
  if (old) {
    const before = await mine(old.b, old.t);
    if (before?.status === "held") await release(before, "replaced by a new choice");
  }

  // One at a time from "is it free?" to "kept", so two people can't keep the same time.
  let locked = false;
  for (let i = 0; i < 15 && !locked; i++) {
    locked = await takeLock("booking", 12);
    if (!locked) await sleep(400);
  }
  if (!locked) return no(503, "We're busy for a moment. Please try again.");
  let calendarId: number;
  let blockId: number;
  try {
    const who = whoFor(session, input.therapist);
    if (who === false) return no(400, "Choose your therapist first.");
    const free = (await timesOn(typeId, time.slice(0, 10), who)).get(time);
    if (!free?.length) return no(409, "That time has just been taken. Please choose another.");
    calendarId = free[randomInt(free.length)];
    const block = await acuity("blocks", {
      method: "POST",
      body: {
        start: acuityTime(at(time) - info.before * 60_000),
        end: acuityTime(at(time) + (info.minutes + info.after) * 60_000),
        calendarID: calendarId,
        notes: `Website booking: ${firstName} is paying now (${session.name}). Removed automatically.`,
      },
    });
    blockId = Number(block.id);
    kept.clear(); // that time is no longer free
  } finally {
    await dropLock("booking");
  }

  const booking: Booking = {
    code: newCode(),
    token: randomBytes(18).toString("base64url"),
    status: "held",
    session: session.id,
    typeId,
    name: session.name,
    price: session.price,
    time,
    calendarId,
    blockId,
    firstName,
    lastName,
    email,
    phone,
    createdAt: new Date().toISOString(),
  };
  try {
    await putNewBooking(booking);
    const link = await paymentLink(booking);
    await updateBooking(booking.code, { squareOrder: link.order_id, squareLink: link.id, squareUrl: link.url });
    return ok({ url: link.url, b: booking.code, t: booking.token });
  } catch (e) {
    await acuity(`blocks/${blockId}`, { method: "DELETE", body: undefined }).catch(() => {});
    await updateBooking(booking.code, { status: "expired" }, "held", `checkout not started: ${(e as Error).message}`).catch(() => {});
    throw e;
  }
}

/* ───────────────────────────── paid: into Acuity ───────────────────────────── */

/** The booking in Acuity, if it is already there (so nothing is ever booked twice). */
async function inAcuity(b: Booking): Promise<Record<string, any> | null> {
  const day = b.time.slice(0, 10);
  const list = (await acuity(`appointments?minDate=${day}&maxDate=${day}&appointmentTypeID=${b.typeId}&calendarID=${b.calendarId}&max=100`)) as unknown as any[];
  return list.find((a) => at(String(a.datetime)) === at(b.time) && String(a.email ?? "").toLowerCase() === b.email) ?? null;
}

/** Paid in Square: claims the booking (once) and puts it into Acuity. */
async function place(b: Booking): Promise<Booking> {
  if (!(await updateBooking(b.code, { status: "placing", paidAt: new Date().toISOString() }, "held", "paid in Square"))) return (await getBooking(b.code)) ?? b;
  return finish({ ...b, status: "placing" });
}

async function finish(b: Booking): Promise<Booking> {
  let appointment: Record<string, any> | null = null;
  let byCode = Boolean(b.paidInAcuity);
  try {
    appointment = await inAcuity(b);
    if (!appointment) {
      // A one-use code that pays for this session, so Acuity shows the booking as paid.
      const product = PAID_WITH[b.session];
      if (product && !byCode) {
        try {
          await acuityCertificate(product, b.code, b.email);
          byCode = true;
          await updateBooking(b.code, { paidInAcuity: true });
        } catch (e) {
          console.error("paid code", b.code, e);
        }
      }
      if (b.blockId) await acuity(`blocks/${b.blockId}`, { method: "DELETE", body: undefined }).catch((e) => console.error("delete block", b.code, e));

      const details = {
        datetime: b.time,
        appointmentTypeID: b.typeId,
        calendarID: b.calendarId,
        firstName: b.firstName,
        lastName: b.lastName,
        email: b.email,
        timezone: PERTH,
        ...(b.phone ? { phone: b.phone } : {}),
      };
      // As a client would book it; then, since the time was kept for them, as the studio would (no rules about notice);
      // last without the code, in case the code is what Acuity won't take.
      const tries: { admin: boolean; code: boolean; wait?: number }[] = [
        { admin: false, code: byCode },
        { admin: false, code: byCode, wait: 1500 },
        { admin: true, code: byCode },
        ...(byCode ? [{ admin: true, code: false }] : []),
      ];
      for (const t of tries) {
        if (t.wait) await sleep(t.wait);
        try {
          appointment = await acuity(`appointments${t.admin ? "?admin=true" : ""}`, { method: "POST", body: { ...details, ...(t.code ? { certificate: b.code } : {}) } });
          byCode = t.code;
          break;
        } catch (e) {
          console.error("book", b.code, JSON.stringify(t), e);
        }
      }
    }
  } catch (e) {
    console.error("finish", b.code, e);
  }

  if (!appointment?.id) {
    await updateBooking(b.code, { status: "stuck" }, "placing", "paid, but Acuity didn't take the booking");
    const text = [
      "A session was paid for on the website, but could not be added to Acuity.",
      "",
      `${b.firstName} ${b.lastName}, ${b.email}${b.phone ? `, ${b.phone}` : ""}`,
      `${b.name}, ${spoken(b.time)} (Perth time)`,
      `Paid: $${b.price} through Square. Reference ${b.code}.`,
      "",
      "Please add the booking in Acuity by hand, or call the client to choose another time or refund them in Square.",
    ].join("\n");
    await sendMail({ to: STUDIO, subject: `Paid booking needs adding by hand: ${b.firstName} ${b.lastName}`, text, html: `<pre style="font:14px/1.5 sans-serif;white-space:pre-wrap">${text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre>` }).catch((e) =>
      console.error("stuck mail", b.code, e),
    );
    return { ...b, status: "stuck" };
  }

  const note = `PAID ONLINE: $${b.price} through Square on the website (card, Apple Pay, Google Pay or Afterpay). Nothing to collect. Ref ${b.code}.`;
  const notes = String(appointment.notes ?? "").trim();
  if (!notes.includes(b.code))
    await acuity(`appointments/${appointment.id}?admin=true&noEmail=true`, { method: "PUT", body: { notes: notes ? `${notes}\n\n${note}` : note } }).catch((e) => console.error("paid note", b.code, e));
  const done: Partial<Booking> = { status: "booked", appointment: Number(appointment.id), manage: String(appointment.confirmationPage ?? ""), paidInAcuity: byCode };
  await updateBooking(b.code, done, "placing", `booked in Acuity as ${appointment.id}${byCode ? ", paid with its code" : ", marked paid in notes"}`);
  kept.clear();
  return { ...b, ...done };
}

export async function bookingStatus(code: string, token: string): Promise<Result> {
  const b = await mine(code, token);
  if (!b) return no(422, `We couldn't find that booking. ${CALL}`);
  let now = b;
  if (b.status === "held" && b.squareOrder && (await squareOrderPaid(b.squareOrder))) now = await place(b);
  const late = now.status === "held" && Date.now() - Date.parse(now.createdAt) > HOLD_MINUTES * 60_000;
  return ok({
    // waiting: not paid yet, or being booked this second.
    state: now.status === "booked" ? "booked" : now.status === "stuck" ? "stuck" : now.status === "expired" || late ? "expired" : "waiting",
    paid: now.status !== "held" && now.status !== "expired",
    session: now.session,
    typeId: now.typeId,
    name: now.name,
    time: now.time,
    ...(now.status === "booked" ? { appointment: String(now.appointment), manage: now.manage } : {}),
    ...(now.status === "held" && !late ? { pay: now.squareUrl } : {}),
  });
}

/** Every 10 minutes: books what was paid with the tab closed, and releases times nobody paid for. */
export async function sweepBookings() {
  let booked = 0;
  let released = 0;
  for (const b of await openBookings()) {
    try {
      if (b.status === "held") {
        if (b.squareOrder && (await squareOrderPaid(b.squareOrder))) {
          if ((await place(b)).status === "booked") booked++;
        } else if (Date.now() - Date.parse(b.createdAt) > HOLD_MINUTES * 60_000) {
          if ((await release(b, "not paid in time")).status === "expired") released++;
        }
      } else if (b.status === "placing" && Date.now() - Date.parse(b.paidAt ?? b.createdAt) > 3 * 60_000) {
        // Stopped halfway (a timeout): pick it up again.
        if ((await finish(b)).status === "booked") booked++;
      }
    } catch (e) {
      console.error("sweep booking", b.code, e);
    }
  }
  return { booked, released };
}
