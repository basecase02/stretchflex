// The new system's core. Every booking change, however it was made, comes through
// processAppointment: from Acuity's webhook at once, from a follow-up look when a booking waits
// for its therapist (followUp), and from the check every 10 minutes (reconcile), which compares
// Acuity with what we last knew and catches anything a webhook missed. Each email is written to the email log before it is sent, so it is sent once,
// retried if sending fails, and its delivery is recorded when SES reports back.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { SITE_URL } from "../../src/content/site";
import { bookingToken } from "../booking-token";
import * as T from "./emails";
import { decide, differs, fullName, money, perth, perthDay, THERAPIST_WAIT_MS, therapistName, when, type Appt, type Change, type Snapshot } from "./rules";

export type Audience = "studio" | "client" | "ops";
export type Status = "due" | "sending" | "sent" | "delivered" | "failed" | "bounced" | "given-up";

export type EmailItem = {
  pk: string;
  sk: string;
  kind: string;
  audience: Audience;
  to: string[];
  bcc: string[];
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
  attachments?: T.Attachment[];
  /** Extra mail headers (List-Unsubscribe on the follow-up). */
  headers?: { name: string; value: string }[];
  status: Status;
  attempts: number;
  createdAt: string;
  claimedAt?: string;
  sentAt?: string;
  messageId?: string;
  lastError?: string;
  delivery?: Record<string, string>;
  /** Every report about it, in order, with the reason when it didn't arrive (the studio's Emails page shows it). */
  log?: { at: string; to: string; status: string; reason?: string }[];
  /** Sent again from the studio's Emails page: the sk of the email it repeats, and who sent it. */
  again?: string;
  by?: string;
};

export interface Store {
  meta(): Promise<{ start: number } | null>;
  setMeta(m: { start: number }): Promise<void>;
  snap<S = Snapshot>(key: string): Promise<S | null>;
  /** Saves only if nobody saved since `prevSeenAt` (null: only if there was none). False if someone did. */
  saveSnap(key: string, snap: { seenAt: string }, prevSeenAt: string | null): Promise<boolean>;
  /** False if this email already exists (it is never made twice). */
  addEmail(e: EmailItem): Promise<boolean>;
  /** Takes an email to send: one that's due, failed (under maxAttempts) or stuck sending since before staleBefore. */
  claim(pk: string, sk: string, nowIso: string, staleBefore: string, maxAttempts: number): Promise<EmailItem | null>;
  sent(pk: string, sk: string, messageId: string, nowIso: string): Promise<void>;
  failed(pk: string, sk: string, error: string, nowIso: string, giveUp: boolean): Promise<void>;
  /** Records what SES said about one recipient; returns the email it was about. */
  delivery(messageId: string, recipient: string, status: string, nowIso: string, reason?: string): Promise<EmailItem | null>;
  open(): Promise<EmailItem[]>;
  since(iso: string): Promise<EmailItem[]>;
  addEvent(day: string, id: string, at: string, line: string): Promise<void>;
  events(day: string): Promise<{ at: string; line: string }[]>;
  /** Every email logged under one key (a booking, an order, a self-test). */
  emails(pk: string): Promise<EmailItem[]>;
  /** A mark kept per client, by a hash of their email: "optout" (no follow-ups), "followup" (when the last one went). */
  clientMark(hash: string, mark: string): Promise<{ at: string } | null>;
  setClientMark(hash: string, mark: string, at: string): Promise<void>;
}

export type Outgoing = { to: string[]; bcc: string[]; replyTo?: string; subject: string; text: string; html: string; kind: string; attachments?: T.Attachment[]; headers?: { name: string; value: string }[] };

export type Config = {
  /** The studio's inbox(es) for its notices. */
  studioTo: string[];
  /** A hidden copy of every email (Basecase). */
  copyTo: string[];
  /** Who gets the daily summary. */
  dailyTo: string[];
  /** Reply-To on the client's emails (the studio's inbox). */
  clientReplyTo?: string;
  clientEmails: boolean;
  /** While testing: client emails go only to these addresses (empty: to every client). */
  clientOnlyTo: string[];
  websiteSendsNew: boolean;
  /** The live site's hold flow still makes unpaid bookings while clients pay (see Settings.websiteHolds). */
  websiteHolds: boolean;
  /** Where Acuity's webhooks should point. */
  webhookUrl: string;
  /** The website, for the bookings page links in client emails (a test copy's address while testing). */
  siteOrigin?: string;
  /** The studio's day-before reminder: one email with tomorrow's sessions, after TOMORROW_HOUR (Perth). */
  studioTomorrow?: boolean;
  /** The client's follow-up after a session: thanks, their next booking or a way to book, a Google review. */
  followUps?: boolean;
  /** Where the unsubscribe page is served (https://…/email, which has GET and POST /unsubscribe). */
  unsubscribeBase?: string;
  maxAttempts: number;
};

export type Deps = {
  acuity: (path: string, init?: { method: string; body: unknown }) => Promise<any>;
  acuityKey: () => Promise<string>;
  apiUser: () => Promise<string>;
  store: Store;
  send: (m: Outgoing) => Promise<string>;
  now: () => number;
  cfg: Config;
  metric: (name: string, value?: number) => void;
  /** Arranges followUp(id, atMs): this function run again, on its own, at atMs. Left out in tests. */
  later?: (id: string, atMs: number) => Promise<void>;
  log: { info: (...a: unknown[]) => void; error: (...a: unknown[]) => void };
};

const EMAIL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i;
const iso = (ms: number) => new Date(ms).toISOString();
const isEmail = (e: unknown) => EMAIL.test(String(e ?? "").trim());
/** May this client be emailed? Any real address, unless testing limits it to a few. */
const clientOk = (d: Deps, e: unknown) => isEmail(e) && (!d.cfg.clientOnlyTo.length || d.cfg.clientOnlyTo.includes(String(e).trim().toLowerCase()));
// "changed" brings the gender answer (and payments, notes, calendar moves) as soon as they happen.
export const WEBHOOK_EVENTS = ["appointment.scheduled", "appointment.rescheduled", "appointment.canceled", "appointment.changed", "order.completed"] as const;

/* ─────────────── Making and sending emails ─────────────── */

/**
 * The client's one-click links: to their bookings page, and to the questions for their therapist.
 * Without the Acuity key, the bookings page asks for their email instead (and the questions link is left out).
 */
async function clientLinks(d: Deps, id: string | number): Promise<{ bookings: string; questions?: string }> {
  const site = (d.cfg.siteOrigin || SITE_URL).replace(/\/+$/, "");
  const key = await d.acuityKey().catch(() => "");
  const k = key ? bookingToken(key, id) : "";
  return { bookings: `${site}/my-bookings?r=${id}${k ? `&k=${k}` : ""}`, ...(k ? { questions: `${site}/before-your-session?r=${id}&k=${k}` } : {}) };
}

function emailFor(c: Change, audience: "studio" | "client", a: Appt, snap: Snapshot, d: Deps, links?: { bookings: string; questions?: string }): Omit<EmailItem, "pk" | "sk" | "status" | "attempts" | "createdAt"> | null {
  const ctx: T.Ctx = { therapist: snap.therapist ?? "", nowMs: d.now(), by: snap.madeBy, sequence: snap.changes, ...links, ...(c.early ? { early: true } : {}) };
  if (c.kind === "answers" && audience === "client") return null;
  const m =
    audience === "studio"
      ? c.kind === "new" ? T.studioNew(a, ctx) : c.kind === "rescheduled" ? T.studioRescheduled(a, c.was!, ctx) : c.kind === "answers" ? T.studioAnswers(a, ctx) : T.studioCancelled(a, ctx)
      : c.kind === "new" ? T.clientBooked(a, ctx) : c.kind === "rescheduled" ? T.clientRescheduled(a, c.was!, ctx) : T.clientCancelled(a, ctx);
  if (audience === "studio") {
    if (!d.cfg.studioTo.length) return null;
    return { kind: c.kind, audience, to: d.cfg.studioTo, bcc: d.cfg.copyTo, replyTo: isEmail(a.email) ? String(a.email).trim() : undefined, ...m };
  }
  if (!clientOk(d, a.email)) return null;
  return { kind: c.kind, audience, to: [String(a.email).trim()], bcc: d.cfg.copyTo, replyTo: d.cfg.clientReplyTo || undefined, ...m };
}

/** Sends one email from the log, if it's this caller's to send. */
export async function sendItem(d: Deps, pk: string, sk: string): Promise<"sent" | "failed" | "skipped"> {
  const now = d.now();
  const item = await d.store.claim(pk, sk, iso(now), iso(now - 10 * 60_000), d.cfg.maxAttempts);
  if (!item) return "skipped";
  try {
    const id = await d.send({ to: item.to, bcc: item.bcc, replyTo: item.replyTo, subject: item.subject, text: item.text, html: item.html, kind: item.kind, attachments: item.attachments, headers: item.headers });
    await d.store.sent(pk, sk, id, iso(d.now()));
    d.metric("EmailSent");
    return "sent";
  } catch (e) {
    const giveUp = item.attempts >= d.cfg.maxAttempts;
    d.log.error("email failed", pk, sk, `attempt ${item.attempts}${giveUp ? ", giving up" : ""}`, String((e as Error)?.message ?? e).slice(0, 300));
    d.metric("EmailFailed");
    if (giveUp) d.metric("EmailGaveUp");
    await d.store.failed(pk, sk, String((e as Error)?.message ?? e).slice(0, 500), iso(d.now()), giveUp).catch((x) => d.log.error("email failed, not recorded", pk, sk, String(x)));
    return "failed";
  }
}

/* ─────────────── Bookings ─────────────── */

export async function processAppointment(d: Deps, id: number | string, from: "webhook" | "check" | "follow-up"): Promise<{ note: string; emails: number }> {
  const meta = await d.store.meta();
  if (!meta) throw new Error("not started: run the seed first");
  const key = `appt#${id}`;
  // Emails this call made: sent by this call even if it has to look at the booking again.
  const made: [string, string][] = [];
  for (let attempt = 0; attempt < 3; attempt++) {
    const a = (await d.acuity(`appointments/${id}`)) as Appt;
    if (!a?.id) throw new Error(`Acuity booking ${id} not found`);
    const snap = await d.store.snap<Snapshot>(key);
    const now = d.now();
    const out = decide(a, snap, { start: meta.start, apiUser: await d.apiUser(), websiteSendsNew: d.cfg.websiteSendsNew, websiteHolds: d.cfg.websiteHolds, clientEmails: d.cfg.clientEmails }, iso(now));
    const links = out.changes.some((c) => c.client) ? await clientLinks(d, a.id) : undefined;
    for (const c of out.changes) {
      for (const audience of ["studio", "client"] as const) {
        if (!c[audience]) continue;
        const e = emailFor(c, audience, a, out.snap, d, audience === "client" ? links : undefined);
        if (!e) continue;
        const sk = `email#${c.kind}#${c.version}#${audience}`;
        if (await d.store.addEmail({ ...e, pk: key, sk, status: "due", attempts: 0, createdAt: iso(now) })) made.push([key, sk]);
      }
    }
    if (!(await d.store.saveSnap(key, out.snap, snap?.seenAt ?? null))) continue; // someone else just looked at it: look again
    // Now waiting for the therapist: look again the moment the wait is over. A booking made on
    // Acuity's own page never gets the gender answer, and its emails go then, not at the next
    // 10-minute check. Arranged once, by whoever saw the wait begin.
    if (d.later && waiting(out.snap) && !waiting(snap)) {
      const madeAt = when(a.datetimeCreated);
      const at = (Number.isFinite(madeAt) ? Math.min(madeAt, now) : now) + THERAPIST_WAIT_MS + FOLLOW_UP_SLACK_MS;
      await d.later(String(id), at).catch((e) => d.log.error("follow-up look not arranged", id, String(e)));
    }
    if (out.changes.length || /new booking|emails these itself/.test(out.note)) {
      const label = { rescheduled: "Rescheduled", cancelled: "Cancelled", answers: "Answers", new: "New booking" }[out.changes[0]?.kind ?? "new"];
      const how = out.snap.madeBy === "website" ? "on the website" : out.snap.madeBy === "studio" ? "by the studio" : "online by the client";
      const was = out.changes[0]?.was ? `, was ${perth(out.changes[0].was.datetime)}` : "";
      await d.store
        .addEvent(perthDay(now), `${out.changes[0]?.kind ?? "new"}#${id}#${out.changes[0]?.version ?? "1"}`, iso(now), `${label}: ${fullName(a) || `booking ${id}`}, ${a.type ?? ""}, ${perth(a.datetime)}${was} (${how})${from === "check" ? "; found by the 10-minute check, not a webhook" : ""}`)
        .catch((e) => d.log.error("event not recorded", id, String(e)));
    }
    if (from === "check" && made.length) d.metric("FoundByCheck", made.length);
    let n = 0;
    for (const [pk, sk] of made) if ((await sendItem(d, pk, sk)) === "sent") n++;
    d.log.info("booking", id, from, out.note, `${made.length} email(s)`);
    return { note: out.note, emails: n };
  }
  throw new Error(`booking ${id}: kept changing while being checked`);
}

const waiting = (s: Snapshot | null) => Boolean(s?.clientPending || s?.studioPending);

/** How long after the therapist wait ends the follow-up look happens: enough to be surely past it. */
export const FOLLOW_UP_SLACK_MS = 5_000;
/** The longest a follow-up look waits (the function may run for 3 minutes). */
export const FOLLOW_UP_MAX_WAIT_MS = 150_000;
const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * The look processAppointment arranges for a booking waiting for its therapist. It waits until
 * `at`, every 15 seconds checking whether the wait has ended already (a website booking's
 * gender answer arrives within seconds, through a webhook, and its emails go then), and then
 * looks at the booking once more, which sends its emails. Whatever it can't do, the 10-minute
 * check does.
 */
export async function followUp(d: Deps, id: string, at: number, sleep = pause): Promise<{ note: string; emails: number }> {
  if (at - d.now() > FOLLOW_UP_MAX_WAIT_MS) return { note: "too far ahead: left to the 10-minute check", emails: 0 };
  for (;;) {
    if (!waiting(await d.store.snap<Snapshot>(`appt#${id}`))) return { note: "nothing waiting", emails: 0 };
    const left = at - d.now();
    if (left <= 0) return processAppointment(d, id, "follow-up");
    await sleep(Math.min(left, 15_000));
  }
}

/* ─────────────── Orders (packages, memberships, gift certificates bought in Acuity) ─────────────── */

export async function processOrder(d: Deps, id: number | string, from: "webhook" | "check"): Promise<{ note: string; emails: number }> {
  const meta = await d.store.meta();
  if (!meta) throw new Error("not started: run the seed first");
  const key = `order#${id}`;
  const known = await d.store.snap<{ seenAt: string }>(key);
  if (known) return { note: "already handled", emails: 0 };
  const o = (await d.acuity(`orders/${id}`)) as T.Order;
  if (!o?.id) throw new Error(`Acuity order ${id} not found`);
  const now = d.now();
  // Acuity gives an order's time without a time zone, so allow two days either way. Orders that
  // existed at the start were remembered by the seed; this only stops very old ones being announced.
  const old = when(o.time) < meta.start - 2 * 86_400_000;
  let made = false;
  if (!old && d.cfg.studioTo.length) {
    const m = T.studioSale(o);
    made = await d.store.addEmail({ pk: key, sk: "email#sale#1#studio", kind: "sale", audience: "studio", to: d.cfg.studioTo, bcc: d.cfg.copyTo, replyTo: isEmail(o.email) ? String(o.email) : undefined, ...m, status: "due", attempts: 0, createdAt: iso(now) });
  }
  await d.store.saveSnap(key, { seenAt: iso(now) }, null);
  if (!old) await d.store.addEvent(perthDay(now), `sale#${id}`, iso(now), `Sale: ${o.title ?? "a purchase"}${money(o.total) ? `, ${money(o.total)}` : ""}, ${fullName(o) || `order ${id}`}`).catch(() => {});
  if (from === "check" && made) d.metric("FoundByCheck");
  const sent = made && (await sendItem(d, key, "email#sale#1#studio")) === "sent";
  return { note: old ? "made before the new system started" : "sale", emails: sent ? 1 : 0 };
}

/* ─────────────── The check every 10 minutes ─────────────── */

const day = (ms: number) => perthDay(ms);

async function upcoming(d: Deps): Promise<Appt[]> {
  const now = d.now();
  const range = `minDate=${day(now - 86_400_000)}&maxDate=${day(now + 180 * 86_400_000)}&max=1000`;
  const [active, cancelled] = await Promise.all([d.acuity(`appointments?${range}`), d.acuity(`appointments?${range}&canceled=true`)]);
  return [...(Array.isArray(active) ? active : []), ...(Array.isArray(cancelled) ? cancelled : []).map((a: Appt) => ({ ...a, canceled: true }))];
}

export async function reconcile(d: Deps) {
  const meta = await d.store.meta();
  if (!meta) throw new Error("not started: run the seed first");
  const found = { checked: 0, looked: 0, emails: 0, retried: 0, reminders: 0, tomorrow: 0, followUps: 0, orders: 0, errors: 0 };

  const list = await upcoming(d);
  for (const a of list) {
    found.checked++;
    try {
      const snap = await d.store.snap<Snapshot>(`appt#${a.id}`);
      if (!differs(a, snap)) continue;
      found.looked++;
      found.emails += (await processAppointment(d, a.id, "check")).emails;
    } catch (e) {
      found.errors++;
      d.log.error("check booking", a.id, String((e as Error)?.message ?? e).slice(0, 300));
    }
  }

  if (d.cfg.clientEmails) found.reminders = await reminders(d, list).catch((e) => (d.log.error("check reminders", String(e)), 0));
  if (d.cfg.clientEmails && d.cfg.followUps) found.followUps = await followUps(d, list).catch((e) => (found.errors++, d.log.error("check follow-ups", String(e)), 0));
  if (d.cfg.studioTomorrow) found.tomorrow = await studioTomorrowEmail(d, list).catch((e) => (found.errors++, d.log.error("check tomorrow", String(e)), 0));

  try {
    const orders = await d.acuity("orders?max=50");
    for (const o of Array.isArray(orders) ? orders : []) {
      if (await d.store.snap(`order#${o.id}`)) continue;
      found.orders++;
      await processOrder(d, o.id, "check").catch((e) => (found.errors++, d.log.error("check order", o.id, String(e).slice(0, 300))));
    }
  } catch (e) {
    found.errors++;
    d.log.error("check orders", String((e as Error)?.message ?? e).slice(0, 300));
  }

  // Emails still due, failed, or stuck sending: try again.
  for (const e of await d.store.open()) {
    if (e.status === "failed" || e.status === "due" || (e.status === "sending" && Date.parse(e.claimedAt ?? "") < d.now() - 10 * 60_000)) {
      if ((await sendItem(d, e.pk, e.sk)) === "sent") found.retried++;
    }
  }

  d.metric("CheckRan");
  d.log.info("check", JSON.stringify(found));
  return found;
}

/**
 * The day-before reminder, once per booking time, about 26 hours before: while online changes (open
 * until 24 hours before) are still possible. Not for sessions booked or moved within those 26 hours:
 * the "booked" or "new time" email has just told them.
 */
/**
 * A session booked (or last moved) at least 26 hours ahead gets its reminder the day before, from 26
 * hours before. One booked less than a day ahead, but at least this many hours, gets it on the day,
 * from 2 hours before. Booked closer than that: none (their "booked" email has only just gone).
 */
export const SAME_DAY_MIN_LEAD_H = 6;

async function reminders(d: Deps, list: Appt[]): Promise<number> {
  const now = d.now();
  let n = 0;
  for (const a of list) {
    if (a.canceled) continue;
    const hours = (when(a.datetime) - now) / 3_600_000;
    if (!(hours > 1 && hours <= 26) || !clientOk(d, a.email)) continue;
    const snap = await d.store.snap<Snapshot>(`appt#${a.id}`);
    if (!snap?.announced || snap.clientPending || snap.cancelNoticed) continue;
    const settled = snap.movedAt ? Date.parse(snap.movedAt) : when(a.datetimeCreated);
    const lead = Number.isFinite(settled) ? (when(a.datetime) - settled) / 3_600_000 : Infinity;
    const kind = lead >= 26 ? (hours > 2 ? "reminder" : "") : lead >= SAME_DAY_MIN_LEAD_H && hours <= 2 ? "reminder-today" : "";
    if (!kind) continue;
    const pk = `appt#${a.id}`;
    const sk = `email#${kind}#${a.datetime}#client`;
    const m = T.clientReminder(a, { therapist: snap.therapist || therapistName(a, snap.madeBy), nowMs: now, by: snap.madeBy, ...(await clientLinks(d, a.id)) });
    if (await d.store.addEmail({ pk, sk, kind, audience: "client", to: [String(a.email).trim()], bcc: d.cfg.copyTo, replyTo: d.cfg.clientReplyTo || undefined, ...m, status: "due", attempts: 0, createdAt: iso(now) })) {
      if ((await sendItem(d, pk, sk)) === "sent") n++;
    }
  }
  return n;
}

/** The thank-you goes this many minutes after a session starts, and never before it has ended... */
export const FOLLOW_UP_AFTER_START_MIN = 60;
/** ...between these hours, Perth time (one due later in the evening goes the next morning)... */
export const FOLLOW_UP_HOURS = [8, 20] as const;
/** ...no later than this many hours after the session started (a missed one is dropped, not sent days late)... */
export const FOLLOW_UP_WITHIN_H = 16;
/** ...and at most once in this many days per client, so regulars aren't asked after every session. */
export const FOLLOW_UP_EVERY_DAYS = 28;

const emailHash = (email: unknown) => createHash("sha256").update(String(email ?? "").trim().toLowerCase()).digest("hex");
const optOutToken = (key: string, hash: string) => createHmac("sha256", key).update(`stretchflex-unsubscribe:${hash}`).digest("base64url").slice(0, 24);

/** The unsubscribe link for an email address: a hash of it, and a token under the Acuity API key (as bookingToken). */
export async function unsubscribeLink(d: Deps, email: string): Promise<string> {
  const h = emailHash(email);
  return `${d.cfg.unsubscribeBase}/unsubscribe?h=${h}&t=${optOutToken(await d.acuityKey(), h)}`;
}

/** The unsubscribe link, checked; with `confirm` (the page's button, or a mail app's one-click POST) the client is opted out. */
export async function unsubscribe(d: Deps, h: string, t: string, confirm: boolean): Promise<"ok" | "done" | "bad"> {
  if (!/^[0-9a-f]{64}$/.test(h) || !t) return "bad";
  const want = Buffer.from(optOutToken(await d.acuityKey(), h));
  const got = Buffer.from(t);
  if (got.length !== want.length || !timingSafeEqual(got, want)) return "bad";
  if (!confirm) return "ok";
  await d.store.setClientMark(h, "optout", iso(d.now()));
  d.log.info("unsubscribed from follow-ups", h.slice(0, 8));
  return "done";
}

/**
 * The client's thank-you: from FOLLOW_UP_AFTER_START_MIN after a session started, once it has ended
 * (not cancelled, so not a no-show either), within FOLLOW_UP_HOURS and FOLLOW_UP_WITHIN_H, once per booking and at most once every
 * FOLLOW_UP_EVERY_DAYS per client, never to someone who unsubscribed.
 */
async function followUps(d: Deps, list: Appt[]): Promise<number> {
  if (!d.cfg.unsubscribeBase) return 0;
  const now = d.now();
  const hour = new Date(now + 8 * 3_600_000).getUTCHours(); // Perth is UTC+8 all year
  if (hour < FOLLOW_UP_HOURS[0] || hour >= FOLLOW_UP_HOURS[1]) return 0;
  let n = 0;
  for (const a of list) {
    if (a.canceled || !clientOk(d, a.email)) continue;
    const start = when(a.datetime);
    const due = start + Math.max(FOLLOW_UP_AFTER_START_MIN, Number(a.duration) || 30) * 60_000;
    if (!(now >= due && now - start < FOLLOW_UP_WITHIN_H * 3_600_000)) continue;
    const pk = `appt#${a.id}`;
    const sk = "email#followup#1#client";
    const snap = await d.store.snap<Snapshot>(pk);
    if (!snap) continue;
    const h = emailHash(a.email);
    if (await d.store.clientMark(h, "optout")) continue;
    const last = await d.store.clientMark(h, "followup");
    if (last && now - Date.parse(last.at) < FOLLOW_UP_EVERY_DAYS * 86_400_000) continue;
    const next = list
      .filter((b) => !b.canceled && b.id !== a.id && emailHash(b.email) === h && when(b.datetime) > now)
      .sort((x, y) => when(x.datetime) - when(y.datetime))[0];
    const link = await unsubscribeLink(d, String(a.email));
    const m = T.clientFollowUp(a, { therapist: snap.therapist ?? "", nowMs: now, by: snap.madeBy }, { next, unsubscribe: link });
    const headers = [
      { name: "List-Unsubscribe", value: `<${link}>` },
      { name: "List-Unsubscribe-Post", value: "List-Unsubscribe=One-Click" },
    ];
    if (await d.store.addEmail({ pk, sk, kind: "followup", audience: "client", to: [String(a.email).trim()], bcc: d.cfg.copyTo, replyTo: d.cfg.clientReplyTo || undefined, headers, ...m, status: "due", attempts: 0, createdAt: iso(now) })) {
      await d.store.setClientMark(h, "followup", iso(now));
      if ((await sendItem(d, pk, sk)) === "sent") n++;
    }
  }
  return n;
}

/** From this hour (Perth time), the studio gets the list of tomorrow's sessions. */
export const TOMORROW_HOUR = 17;

/**
 * The studio's day-before reminder: once a day, at the first check from 5 pm Perth, one email with
 * every session booked for tomorrow. A day with nothing booked sends nothing. Each day is decided
 * once (remembered under tomorrow#<day>), so a booking made later that evening doesn't send a
 * second list: it has its own New booking email.
 */
async function studioTomorrowEmail(d: Deps, list: Appt[]): Promise<number> {
  if (!d.cfg.studioTo.length) return 0;
  const now = d.now();
  if (new Date(now + 8 * 3_600_000).getUTCHours() < TOMORROW_HOUR) return 0; // Perth is UTC+8 all year
  const tomorrow = perthDay(now + 86_400_000);
  const pk = `tomorrow#${tomorrow}`;
  const sk = "email#tomorrow#1#studio";
  if (await d.store.snap(pk)) {
    // Decided already; an email left unsent (a failed send) is retried with the other open emails.
    return 0;
  }
  const sessions = list.filter((a) => !a.canceled && perthDay(when(a.datetime)) === tomorrow).sort((x, y) => when(x.datetime) - when(y.datetime));
  const items: T.TomorrowItem[] = [];
  for (const a of sessions) items.push({ a, therapist: (await d.store.snap<Snapshot>(`appt#${a.id}`))?.therapist ?? "" });
  let made = false;
  if (items.length) {
    const m = T.studioTomorrow(items);
    made = await d.store.addEmail({ pk, sk, kind: "tomorrow", audience: "studio", to: d.cfg.studioTo, bcc: d.cfg.copyTo, ...m, status: "due", attempts: 0, createdAt: iso(now) });
  }
  if (!(await d.store.saveSnap(pk, { seenAt: iso(now) }, null))) return 0; // another check got there first
  return made && (await sendItem(d, pk, sk)) === "sent" ? 1 : 0;
}

/** First run only: remembers every current booking and order, so nothing old is emailed. */
export async function seed(d: Deps) {
  const had = await d.store.meta();
  const start = had?.start ?? d.now();
  if (!had) await d.store.setMeta({ start });
  let bookings = 0;
  let orders = 0;
  const apiUser = await d.apiUser();
  for (const a of await upcoming(d)) {
    const key = `appt#${a.id}`;
    if (await d.store.snap(key)) continue;
    // Made after the start (a second run of the seed): left for the check, which emails it.
    if (when(a.datetimeCreated) >= start) continue;
    // Made before the start: decide() remembers it without emailing.
    const out = decide(a, null, { start, apiUser, websiteSendsNew: true, websiteHolds: true, clientEmails: false }, iso(d.now()));
    if (await d.store.saveSnap(key, out.snap, null)) bookings++;
  }
  const list = await d.acuity("orders?max=50").catch(() => []);
  for (const o of Array.isArray(list) ? list : []) if (await d.store.saveSnap(`order#${o.id}`, { seenAt: iso(d.now()) }, null)) orders++;
  d.log.info("seed", { start: iso(start), bookings, orders });
  return { start: iso(start), bookings, orders };
}

/* ─────────────── Acuity's webhooks ─────────────── */

/** True if Acuity signed this body with our API key (base64 HMAC-SHA256 in x-acuity-signature). */
export function signedByAcuity(body: string, signature: string, key: string): boolean {
  if (!signature || !key) return false;
  const want = Buffer.from(createHmac("sha256", key).update(body, "utf8").digest("base64"));
  const got = Buffer.from(signature.trim());
  return want.length === got.length && timingSafeEqual(want, got);
}

/** Reads a webhook body: form fields (as Acuity documents) or JSON. */
export function readWebhook(body: string): { action: string; id: string } {
  let action = "";
  let id = "";
  const t = body.trim();
  if (t.startsWith("{")) {
    try {
      const j = JSON.parse(t);
      action = String(j.action ?? j.event ?? "");
      id = String(j.id ?? "");
    } catch {}
  } else {
    const f = new URLSearchParams(t);
    action = f.get("action") ?? "";
    id = f.get("id") ?? "";
  }
  return { action: action.replace(/^appointment\./, ""), id };
}

export async function webhook(d: Deps, body: string, signature: string): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!signedByAcuity(body, signature, await d.acuityKey())) {
    d.log.error("webhook", "signature didn't match; ignored");
    return { status: 401, body: { error: "bad signature" } };
  }
  const { action, id } = readWebhook(body);
  if (!/^\d{1,12}$/.test(id)) return { status: 400, body: { error: "no id" } };
  // An error here answers 500, so Acuity tries again (for up to 24 hours); the 10-minute check also catches it.
  if (action === "order.completed") return { status: 200, body: { ok: true, ...(await processOrder(d, id, "webhook")) } };
  if (["scheduled", "rescheduled", "canceled", "changed"].includes(action)) return { status: 200, body: { ok: true, ...(await processAppointment(d, id, "webhook")) } };
  return { status: 200, body: { ok: true, note: `ignored: ${action}` } };
}

/** Are all our webhooks registered with Acuity, pointing at us, and on? */
export async function webhookHealth(d: Deps): Promise<{ ok: boolean; text: string }> {
  const list = (await d.acuity("webhooks")) as { event: string; target: string; status: string }[];
  const ours = (Array.isArray(list) ? list : []).filter((w) => w.target === d.cfg.webhookUrl);
  // Acuity marks a webhook it has given up on; anything else counts as on.
  const problems = WEBHOOK_EVENTS.filter((ev) => !ours.some((w) => w.event === ev && !/disabled|inactive|fail|off/i.test(String(w.status ?? ""))));
  const ok = problems.length === 0;
  if (!ok) d.metric("WebhookProblem");
  return { ok, text: ok ? `all on (${WEBHOOK_EVENTS.length})` : `missing or off: ${problems.join(", ")}` };
}

/* ─────────────── What SES says happened ─────────────── */

export async function sesEvent(d: Deps, message: any) {
  const type = String(message?.eventType ?? message?.notificationType ?? "");
  const id = String(message?.mail?.messageId ?? "");
  if (!id) return;
  const now = iso(d.now());
  // A report can arrive before the send is recorded: if so, fail, and Lambda brings it back in a minute.
  const young = d.now() - Date.parse(String(message?.mail?.timestamp ?? "")) < 5 * 60_000;
  /** Records the status for each recipient; true if it was about a real email (not a self-test). */
  const mark = async (list: { emailAddress?: string; status?: string; diagnosticCode?: string }[] | string[] | undefined, status: string, why = "") => {
    let real = false;
    for (const r of list ?? []) {
      const addr = typeof r === "string" ? r : String(r.emailAddress ?? "");
      // Why, in the words of SES and the client's mail provider, with any address in them shortened.
      const reason = [why, ...(typeof r === "string" ? [] : [r.status, r.diagnosticCode])].filter(Boolean).join(" | ").replace(/\s+/g, " ").replace(/([^\s<>"'@])[^\s<>"'@]*(@[^\s<>"'@]+)/g, "$1…$2").slice(0, 600);
      const e = await d.store.delivery(id, addr, status, now, reason || undefined);
      if (!e && young) throw new Error(`SES message ${id} not recorded yet`);
      if (e?.kind !== "selftest") real = true;
      const line = ["email not delivered", status, e?.pk ?? "?", e?.sk ?? "?", e?.audience ?? "?", addr.replace(/^(.).*(@.*)$/, "$1…$2")];
      if (reason) line.push("reason:", reason);
      if (status === "delayed" || e?.kind === "selftest") d.log.info(...line);
      else if (status !== "delivered") d.log.error(...line);
    }
    return real;
  };
  if (type === "Delivery") await mark(message.delivery?.recipients, "delivered");
  else if (type === "Bounce") {
    const hard = message.bounce?.bounceType === "Permanent";
    if (await mark(message.bounce?.bouncedRecipients, hard ? "bounced" : "soft-bounced", [message.bounce?.bounceType, message.bounce?.bounceSubType].filter(Boolean).join("/"))) d.metric("EmailBounced");
  } else if (type === "Complaint") {
    if (await mark(message.complaint?.complainedRecipients, "complaint", message.complaint?.complaintFeedbackType)) d.metric("EmailComplaint");
  } else if (type === "Reject" || type === "Rendering Failure" || type === "RenderingFailure") {
    if (await mark(message.mail?.destination, "rejected", message.reject?.reason ?? message.failure?.errorMessage)) d.metric("EmailFailed");
  } else if (type === "DeliveryDelay") await mark(message.deliveryDelay?.delayedRecipients, "delayed", message.deliveryDelay?.delayType);
}

/* ─────────────── Checking it works ─────────────── */

/** Sends three emails to Amazon's test mailboxes (delivered, bounced, spam complaint) through the
 *  real log, sender and SES reports. Read the outcome a minute later with { action: "log", key }. */
export async function selftest(d: Deps) {
  const now = d.now();
  const key = `selftest#${iso(now)}`;
  const cases = [["delivered", "success"], ["bounce", "bounce"], ["complaint", "complaint"]] as const;
  const result: Record<string, string> = {};
  for (const [name, box] of cases) {
    const sk = `email#selftest#${name}#ops`;
    const text = `A self-test of the StretchFLEX email system (${name}). Expected outcome: ${name}.`;
    await d.store.addEmail({ pk: key, sk, kind: "selftest", audience: "ops", to: [`${box}@simulator.amazonses.com`], bcc: [], subject: `Self-test: ${name}`, text, html: `<p>${text}</p>`, status: "due", attempts: 0, createdAt: iso(now) });
    result[name] = await sendItem(d, key, sk);
  }
  return { key, sent: result };
}

/** The email log for one key, oldest first, for checking by hand. */
export async function emailLog(d: Deps, key: string) {
  return (await d.store.emails(key))
    .sort((x, y) => x.createdAt.localeCompare(y.createdAt))
    .map((e) => ({ email: e.sk, to: e.to, subject: e.subject, status: e.status, attempts: e.attempts, sentAt: e.sentAt, delivery: e.delivery, lastError: e.lastError }));
}

/**
 * Sends an email from the log again, as the studio asks on its Emails page (api/gift/emails-page.ts): the same
 * email, to the address given (corrected, if it was wrong), with a line of theirs on top if they add one. It is
 * logged and tracked as an email of its own beside the first. Pressed twice within a minute, it goes once.
 */
export async function resend(d: Deps, key: string, sk: string, to: string[], note = "", by = ""): Promise<{ ok: boolean; sk?: string; error?: "missing" | "address" | "twice" | "failed" }> {
  const was = (await d.store.emails(key)).find((e) => e.sk === sk);
  if (!was || was.audience === "ops") return { ok: false, error: "missing" };
  const list = [...new Set(to.map((t) => String(t).trim()).filter(Boolean))];
  if (!list.length || list.length > 5 || !list.every((t) => (was.audience === "client" ? clientOk(d, t) : isEmail(t)))) return { ok: false, error: "address" };
  const words = note.trim().slice(0, 500);
  const safe = words.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\r?\n/g, "<br>");
  const top = words ? `<div style="max-width:560px;margin:0 auto;padding:24px 20px 0;font-family:Arial,sans-serif;font-size:16px;line-height:24px;color:#06314e;">${safe}</div>` : "";
  const now = iso(d.now());
  const first = sk.split("#again#")[0];
  const next = `${first}#again#${now.slice(0, 16)}`;
  const made = await d.store.addEmail({
    pk: key, sk: next, kind: was.kind, audience: was.audience, to: list, bcc: d.cfg.copyTo, replyTo: was.replyTo, subject: was.subject,
    text: words ? `${words}\n\n${was.text}` : was.text, html: top ? was.html.replace(/<body[^>]*>/i, (b) => b + top) : was.html,
    attachments: was.attachments, headers: was.headers, status: "due", attempts: 0, createdAt: now, again: sk, by: by.slice(0, 120) || undefined,
  });
  if (!made) return { ok: false, error: "twice", sk: next };
  // One that doesn't go now is tried again by the 10-minute check, as any other.
  const went = await sendItem(d, key, next);
  return went === "failed" ? { ok: false, error: "failed", sk: next } : { ok: true, sk: next };
}

/* ─────────────── The daily summary ─────────────── */

export async function daily(d: Deps) {
  const now = d.now();
  const yesterday = perthDay(now - 86_400_000);
  const [events, emails, hooks, today] = await Promise.all([
    d.store.events(yesterday),
    d.store.since(iso(now - 86_400_000)),
    webhookHealth(d).catch((e) => ({ ok: false, text: `couldn't check (${String((e as Error)?.message ?? e).slice(0, 80)})` })),
    d.acuity(`appointments?minDate=${perthDay(now)}&maxDate=${perthDay(now)}&max=200`).catch(() => []),
  ]);
  const real = emails.filter((e) => e.audience !== "ops");
  const problems = real
    .filter((e) => !["sent", "delivered"].includes(e.status) || Object.values(e.delivery ?? {}).some((s) => s !== "delivered"))
    .map((e) => `${e.subject}: ${e.status}${e.lastError ? ` (${e.lastError.slice(0, 80)})` : ""}${Object.entries(e.delivery ?? {}).filter(([, s]) => s !== "delivered").map(([r, s]) => `, ${r.replace(/^(.).*(@.*)$/, "$1…$2")} ${s}`).join("")}`);
  const report: T.DayReport = {
    day: yesterday,
    events: events.sort((x, y) => x.at.localeCompare(y.at)).map((e) => ({ at: perth(e.at).split(", ")[1] ?? "", line: e.line })),
    emails: { sent: real.filter((e) => e.sentAt).length, delivered: real.filter((e) => e.status === "delivered").length, problems },
    today: (Array.isArray(today) ? today : []).sort((x: Appt, y: Appt) => when(x.datetime) - when(y.datetime)).map((a: Appt) => ({ at: perth(a.datetime).split(", ")[1] ?? "", line: `${a.type ?? ""} with ${a.calendar ?? ""}: ${fullName(a)}` })),
    webhooks: hooks.text,
  };
  if (!d.cfg.dailyTo.length) return report;
  const m = T.dailySummary(report);
  const pk = `daily#${yesterday}`;
  if (await d.store.addEmail({ pk, sk: "email#daily#1#ops", kind: "daily", audience: "ops", to: d.cfg.dailyTo, bcc: [], ...m, status: "due", attempts: 0, createdAt: iso(now) })) await sendItem(d, pk, "email#daily#1#ops");
  return report;
}
