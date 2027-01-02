// Every email scenario, against a fake Acuity, a fake mailer and an in-memory store that keeps the
// same rules as DynamoDB (conditional saves, one claim per send). Run: npm run test:notify
import { strict as assert } from "node:assert";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { daily, followUp, FOLLOW_UP_SLACK_MS, processAppointment, unsubscribe, processOrder, reconcile, resend, seed, sesEvent, webhook, webhookHealth, type Config, type Deps, type EmailItem, type Outgoing, type Store } from "./notify";
import type { Appt } from "./rules";
import { clientBooked, testMark } from "./emails";
import { bookingToken, tokenMatches } from "../booking-token";

const KEY = "test-api-key";
const API_USER = "info@basecasetech.com.au";
const HOUR = 3_600_000;

/** Acuity time with Perth's offset, as the API writes it. */
const acuityTime = (ms: number) => new Date(ms + 8 * HOUR).toISOString().replace(/\.\d{3}Z$/, "+0800");
/** An order's time, as Acuity writes it: no time zone. */
const orderTime = (ms: number) => new Date(ms + 8 * HOUR).toISOString().replace("T", " ").replace(/\.\d{3}Z$/, "");

function memoryStore(): Store & { items: Map<string, any> } {
  const items = new Map<string, any>();
  const k = (pk: string, sk: string) => `${pk}|${sk}`;
  const copy = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
  return {
    items,
    async meta() {
      const m = items.get(k("meta", "start"));
      return m ? { start: m.start } : null;
    },
    async setMeta(m) {
      if (!items.has(k("meta", "start"))) items.set(k("meta", "start"), { ...m });
    },
    async snap(key) {
      return copy(items.get(k(key, "snap"))?.snap ?? null);
    },
    async saveSnap(key, snap, prev) {
      const had = items.get(k(key, "snap"));
      if (prev === null ? had : had?.seenAt !== prev) return false;
      items.set(k(key, "snap"), { snap: copy(snap), seenAt: snap.seenAt });
      return true;
    },
    async addEmail(e) {
      if (items.has(k(e.pk, e.sk))) return false;
      items.set(k(e.pk, e.sk), { ...copy(e), pending: "yes" });
      return true;
    },
    async claim(pk, sk, now, stale, max) {
      const e = items.get(k(pk, sk));
      if (!e) return null;
      const ok = e.status === "due" || (e.status === "failed" && e.attempts < max) || (e.status === "sending" && e.claimedAt < stale && e.attempts < max);
      if (!ok) return null;
      Object.assign(e, { status: "sending", claimedAt: now, attempts: (e.attempts ?? 0) + 1 });
      return copy(e);
    },
    async sent(pk, sk, id, now) {
      const e = items.get(k(pk, sk));
      Object.assign(e, { status: "sent", sentAt: now, messageId: id, delivery: e.delivery ?? {} });
      delete e.pending;
      delete e.lastError;
      items.set(k(`msg#${id}`, "msg"), { epk: pk, esk: sk });
    },
    async failed(pk, sk, error, now, giveUp) {
      const e = items.get(k(pk, sk));
      Object.assign(e, { status: giveUp ? "given-up" : "failed", lastError: error, failedAt: now });
      if (giveUp) delete e.pending;
    },
    async delivery(id, recipient, status, at, reason) {
      const m = items.get(k(`msg#${id}`, "msg"));
      if (!m) return null;
      const e = items.get(k(m.epk, m.esk));
      const isTo = e.to.includes(recipient);
      const had = e.delivery[recipient];
      if ((status === "delivered" || status === "delayed") && had && had !== "delayed") return copy(e);
      e.delivery[recipient] = status;
      (e.log ??= []).push({ at, to: recipient, status, reason });
      if (isTo && (status === "delivered" ? e.status === "sent" : status !== "delayed")) e.status = status;
      return copy(e);
    },
    async open() {
      return [...items.values()].filter((v) => v.pending).map(copy);
    },
    async since(t) {
      return [...items.values()].filter((v) => v.sk?.startsWith?.("email#") && v.createdAt >= t).map(copy);
    },
    async addEvent(day, id, at, line) {
      if (!items.has(k(`day#${day}`, `ev#${id}`))) items.set(k(`day#${day}`, `ev#${id}`), { at, line, day });
    },
    async emails(pk) {
      return [...items.entries()].filter(([key]) => key.startsWith(`${pk}|email#`)).map(([, v]) => copy(v));
    },
    async events(day) {
      return [...items.entries()].filter(([key]) => key.startsWith(`day#${day}|`)).map(([, v]) => ({ at: v.at, line: v.line }));
    },
    async clientMark(hash, mark) {
      return copy(items.get(k(`client#${hash}`, mark)) ?? null);
    },
    async setClientMark(hash, mark, at) {
      items.set(k(`client#${hash}`, mark), { at });
    },
  };
}

type World = {
  d: Deps;
  store: ReturnType<typeof memoryStore>;
  appts: Map<number, Appt>;
  orders: Map<number, any>;
  hooks: { event: string; target: string; status: string }[];
  outbox: (Outgoing & { id: string })[];
  metrics: string[];
  clock: { now: number };
  failSends: { n: number };
  book: (a: Partial<Appt> & { id: number }) => Appt;
};

function world(cfg: Partial<Config> = {}): World {
  const store = memoryStore();
  const appts = new Map<number, Appt>();
  const orders = new Map<number, any>();
  const hooks: World["hooks"] = [];
  const outbox: World["outbox"] = [];
  const metrics: string[] = [];
  const clock = { now: Date.parse("2027-01-10T01:00:00Z") };
  const failSends = { n: 0 };
  const strip = ({ scheduledBy, ...rest }: Appt) => rest; // Acuity's list leaves scheduledBy out
  const d: Deps = {
    async acuity(path) {
      const [p, q = ""] = path.split("?");
      const query = new URLSearchParams(q);
      if (p === "appointments") {
        const cancelled = query.get("canceled") === "true";
        return [...appts.values()].filter((a) => Boolean(a.canceled) === cancelled).map(strip);
      }
      const one = /^appointments\/(\d+)$/.exec(p);
      if (one) {
        const a = appts.get(Number(one[1]));
        if (!a) throw Object.assign(new Error("Acuity 404"), { status: 404 });
        return structuredClone(a);
      }
      if (p === "orders") return [...orders.values()];
      const o = /^orders\/(\d+)$/.exec(p);
      if (o) return orders.get(Number(o[1]));
      if (p === "webhooks") return hooks;
      if (p === "me") return { email: API_USER };
      throw new Error(`unexpected Acuity call ${path}`);
    },
    acuityKey: async () => KEY,
    apiUser: async () => API_USER,
    store,
    async send(m) {
      if (failSends.n > 0) {
        failSends.n--;
        throw new Error("SES throttled");
      }
      const id = `msg-${outbox.length + 1}`;
      outbox.push({ ...m, id });
      return id;
    },
    now: () => clock.now,
    cfg: { studioTo: ["studio@example.com"], copyTo: ["copy@example.com"], dailyTo: ["ops@example.com"], clientReplyTo: "studio@example.com", clientEmails: false, clientOnlyTo: [], websiteSendsNew: true, websiteHolds: true, webhookUrl: "https://hooks.example.com/acuity", maxAttempts: 5, ...cfg },
    metric: (n) => metrics.push(n),
    log: { info: () => {}, error: () => {} },
  };
  const book = (a: Partial<Appt> & { id: number }) => {
    const full: Appt = {
      datetime: acuityTime(clock.now + 72 * HOUR),
      datetimeCreated: acuityTime(clock.now),
      calendarID: 1,
      calendar: "Bert",
      type: "First Visit (30 min)",
      firstName: "Jo",
      lastName: "Client",
      email: "jo@example.com",
      phone: "0400 000 000",
      paid: "yes",
      amountPaid: "45.00",
      scheduledBy: null,
      confirmationPage: "https://app.acuityscheduling.com/schedule.php?owner=1&action=appt&id[]=x",
      ...a,
    };
    appts.set(full.id, full);
    return full;
  };
  return { d, store, appts, orders, hooks, outbox, metrics, clock, failSends, book };
}

const sign = (body: string, key = KEY) => createHmac("sha256", key).update(body).digest("base64");
const hook = (w: World, action: string, id: number) => {
  const body = `action=${action}&id=${id}&calendarID=1&appointmentTypeID=2`;
  return webhook(w.d, body, sign(body));
};
const subjects = (w: World) => w.outbox.map((m) => m.subject);

test("turning it on emails nothing about existing bookings", async () => {
  const w = world();
  w.book({ id: 1 });
  w.book({ id: 2, canceled: true });
  w.book({ id: 3, scheduledBy: "stretchflexperth@gmail.com" });
  w.clock.now += 60_000;
  const r = await seed(w.d);
  assert.equal(r.bookings, 3);
  w.clock.now += 10 * 60_000;
  await reconcile(w.d);
  assert.deepEqual(w.outbox, []);
});

test("nothing runs before the seed", async () => {
  const w = world();
  w.book({ id: 1 });
  await assert.rejects(() => reconcile(w.d), /seed/);
  const body = "action=scheduled&id=1";
  const r = await webhook(w.d, body, sign(body)).catch((e) => e);
  assert.match(String(r?.message ?? r), /seed/);
});

test("a client's online booking: the studio is told once, by the webhook", async () => {
  const w = world();
  await seed(w.d);
  w.clock.now += 60_000;
  w.book({ id: 10 });
  const r = await hook(w, "scheduled", 10);
  assert.equal(r.status, 200);
  assert.equal(w.outbox.length, 1);
  const m = w.outbox[0];
  assert.deepEqual(m.to, ["studio@example.com"]);
  assert.deepEqual(m.bcc, ["copy@example.com"]);
  assert.equal(m.replyTo, "jo@example.com");
  assert.match(m.subject, /^New booking: Jo Client, First Visit \(30 min\), /);
  assert.match(m.text, /Phone: 0400 000 000/);
  assert.match(m.text, /Paid: \$45/);
  // Acuity sends the same webhook again, and the check runs: still one email.
  await hook(w, "scheduled", 10);
  w.clock.now += 10 * 60_000;
  await reconcile(w.d);
  assert.equal(w.outbox.length, 1);
});

test("a missed webhook: the 10-minute check finds the booking and emails it", async () => {
  const w = world();
  await seed(w.d);
  w.clock.now += 60_000;
  w.book({ id: 11 });
  w.clock.now += 10 * 60_000;
  const r = await reconcile(w.d);
  assert.equal(r.emails, 1);
  assert.match(subjects(w)[0], /^New booking: /);
  assert.ok(w.metrics.includes("FoundByCheck"));
});

test("a booking the studio makes in Acuity: no studio email (they made it)", async () => {
  const w = world();
  await seed(w.d);
  w.clock.now += 60_000;
  w.book({ id: 12, scheduledBy: "stretchflexperth@gmail.com" });
  await hook(w, "scheduled", 12);
  assert.equal(w.outbox.length, 0);
});

test("with client emails on: the client gets Booked, Changed, Cancelled and a reminder", async () => {
  const w = world({ clientEmails: true });
  await seed(w.d);
  w.clock.now += 60_000;
  const a = w.book({ id: 13, scheduledBy: "stretchflexperth@gmail.com" });
  await hook(w, "scheduled", 13);
  assert.deepEqual(w.outbox.map((m) => [m.to[0], m.subject.split(":")[0]]), [["jo@example.com", "You're booked"]]);
  assert.equal(w.outbox[0].replyTo, "studio@example.com");
  assert.match(w.outbox[0].html, /Reschedule or cancel/);
  assert.match(w.outbox[0].html, /acuityscheduling\.com\/schedule\.php/);
  assert.match(w.outbox[0].text, /You can reschedule or cancel online until /);

  w.appts.set(13, { ...a, datetime: acuityTime(w.clock.now + 30 * HOUR) });
  await hook(w, "rescheduled", 13);
  assert.deepEqual(subjects(w).slice(1).map((s) => s.split(":")[0]).sort(), ["New time", "Rescheduled"]);

  w.clock.now += 5 * HOUR;
  await reconcile(w.d); // 25 hours away: the reminder, while online changes are still open
  await reconcile(w.d); // and only once
  const reminder = w.outbox.find((m) => m.subject.startsWith("Tomorrow"))!;
  assert.match(reminder.text, /online until/);
  assert.equal(reminder.replyTo, "studio@example.com"); // a reply reaches the studio, not the sending address
  assert.equal(subjects(w).filter((s) => s.startsWith("Tomorrow")).length, 1);

  w.appts.set(13, { ...w.appts.get(13)!, canceled: true });
  await hook(w, "canceled", 13);
  const last = w.outbox.slice(-2).map((m) => `${m.to[0]} ${m.subject.split(":")[0]}`).sort();
  assert.deepEqual(last, ["jo@example.com Cancelled", "studio@example.com Cancelled"]);
});

test("rescheduled twice: two emails, each saying where it was", async () => {
  const w = world();
  await seed(w.d);
  w.clock.now += 60_000;
  const a = w.book({ id: 14 });
  await hook(w, "scheduled", 14);
  const t1 = acuityTime(w.clock.now + 96 * HOUR);
  w.appts.set(14, { ...a, datetime: t1 });
  await hook(w, "rescheduled", 14);
  w.appts.set(14, { ...a, datetime: acuityTime(w.clock.now + 120 * HOUR) });
  await hook(w, "rescheduled", 14);
  const r = w.outbox.filter((m) => m.subject.startsWith("Rescheduled"));
  assert.equal(r.length, 2);
  assert.match(r[1].text, /Was: /);
  assert.ok(w.store.items.has("appt#14|email#rescheduled#2#studio"));
});

test("moved to another therapist at the same time: nothing sent", async () => {
  const w = world();
  await seed(w.d);
  w.clock.now += 60_000;
  const a = w.book({ id: 15 });
  await hook(w, "scheduled", 15);
  w.appts.set(15, { ...a, calendarID: 2, calendar: "StretchFLEX" });
  await hook(w, "changed", 15);
  w.clock.now += 10 * 60_000;
  await reconcile(w.d);
  assert.equal(w.outbox.length, 1);
});

test("cancelled: the studio is told the notice given and what the policy says", async () => {
  const w = world();
  await seed(w.d);
  w.clock.now += 60_000;
  const a = w.book({ id: 16, datetime: acuityTime(w.clock.now + 30 * HOUR) });
  await hook(w, "scheduled", 16);
  w.appts.set(16, { ...a, canceled: true });
  await hook(w, "canceled", 16);
  await hook(w, "canceled", 16);
  const c = w.outbox.filter((m) => m.subject.startsWith("Cancelled"));
  assert.equal(c.length, 1);
  assert.match(c[0].text, /About 30 hours before/);
  assert.match(c[0].text, /24 to 48 hours' notice/);
  assert.match(c[0].text, /refund is due, give it in Square/);
});

test("a booking made before go-live, cancelled after: the studio is told", async () => {
  const w = world();
  w.book({ id: 17 });
  w.clock.now += 60_000;
  await seed(w.d);
  assert.ok(await w.store.snap("appt#17"));
  w.clock.now += 60_000;
  w.appts.set(17, { ...w.appts.get(17)!, canceled: true });
  await hook(w, "canceled", 17);
  assert.deepEqual(subjects(w).map((s) => s.split(":")[0]), ["Cancelled"]);
});

test("the website's hold flow: holds, payments and released holds send nothing while the website emails itself", async () => {
  const w = world();
  await seed(w.d);
  w.clock.now += 60_000;
  const a = w.book({ id: 18, scheduledBy: API_USER, paid: "no", amountPaid: "0.00" });
  await hook(w, "scheduled", 18);
  w.appts.set(18, { ...a, paid: "yes", amountPaid: "45.00" });
  await hook(w, "changed", 18);
  w.book({ id: 19, scheduledBy: API_USER, paid: "no" });
  await hook(w, "scheduled", 19);
  w.appts.set(19, { ...w.appts.get(19)!, canceled: true });
  await hook(w, "canceled", 19);
  w.clock.now += 10 * 60_000;
  await reconcile(w.d);
  assert.equal(w.outbox.length, 0);
});

test("once the website stops emailing: a paid website booking tells the studio", async () => {
  const w = world({ websiteSendsNew: false });
  await seed(w.d);
  w.clock.now += 60_000;
  const a = w.book({ id: 20, scheduledBy: API_USER, paid: "no" });
  await hook(w, "scheduled", 20);
  assert.equal(w.outbox.length, 0);
  w.appts.set(20, { ...a, paid: "yes" });
  w.clock.now += 10 * 60_000;
  await reconcile(w.d);
  assert.deepEqual(subjects(w).map((s) => s.split(":")[0]), ["New booking"]);
});

test("a failed send is retried by the check, then given up after 5 tries", async () => {
  const w = world();
  await seed(w.d);
  w.clock.now += 60_000;
  w.book({ id: 21 });
  w.failSends.n = 2;
  await hook(w, "scheduled", 21);
  assert.equal(w.outbox.length, 0);
  assert.equal(w.store.items.get("appt#21|email#new#1#studio").status, "failed");
  w.clock.now += 10 * 60_000;
  await reconcile(w.d); // second try fails too
  w.clock.now += 10 * 60_000;
  const r = await reconcile(w.d); // third works
  assert.equal(r.retried, 1);
  assert.equal(w.outbox.length, 1);
  assert.equal(w.store.items.get("appt#21|email#new#1#studio").attempts, 3);

  w.book({ id: 22 });
  w.failSends.n = 99;
  await hook(w, "scheduled", 22);
  for (let i = 0; i < 6; i++) {
    w.clock.now += 10 * 60_000;
    await reconcile(w.d);
  }
  const e = w.store.items.get("appt#22|email#new#1#studio");
  assert.equal(e.status, "given-up");
  assert.equal(e.attempts, 5);
  assert.equal(w.metrics.filter((m) => m === "EmailFailed").length, 2 + 5);
});

test("an email stuck sending (the Lambda died mid-send) is sent by the check after 10 minutes", async () => {
  const w = world();
  await seed(w.d);
  w.clock.now += 60_000;
  w.book({ id: 23 });
  const realSend = w.d.send;
  w.d.send = () => new Promise(() => {}); // never returns
  void hook(w, "scheduled", 23);
  await new Promise((r) => setTimeout(r, 10));
  w.d.send = realSend;
  assert.equal(w.store.items.get("appt#23|email#new#1#studio").status, "sending");
  w.clock.now += 5 * 60_000;
  await reconcile(w.d);
  assert.equal(w.outbox.length, 0); // still within the 10 minutes
  w.clock.now += 6 * 60_000;
  await reconcile(w.d);
  assert.equal(w.outbox.length, 1);
});

test("webhook and check at the same moment: one email", async () => {
  const w = world();
  await seed(w.d);
  w.clock.now += 60_000;
  w.book({ id: 24 });
  await Promise.all([hook(w, "scheduled", 24), hook(w, "scheduled", 24), processAppointment(w.d, 24, "check"), reconcile(w.d)]);
  assert.equal(w.outbox.length, 1);
});

test("webhooks: a wrong signature is refused, JSON bodies work, unknown actions are ignored", async () => {
  const w = world();
  await seed(w.d);
  w.clock.now += 60_000;
  w.book({ id: 25 });
  const body = "action=scheduled&id=25";
  assert.equal((await webhook(w.d, body, sign(body, "someone-else"))).status, 401);
  assert.equal((await webhook(w.d, body, "")).status, 401);
  assert.equal(w.outbox.length, 0);
  const json = JSON.stringify({ action: "appointment.scheduled", id: 25 });
  assert.equal((await webhook(w.d, json, sign(json))).status, 200);
  assert.equal(w.outbox.length, 1);
  const odd = "action=something.else&id=25";
  assert.equal((await webhook(w.d, odd, sign(odd))).body.note, "ignored: something.else");
  const noId = "action=scheduled";
  assert.equal((await webhook(w.d, noId, sign(noId))).status, 400);
});

test("a package bought in Acuity: the studio is told once; older orders are not", async () => {
  const w = world();
  w.orders.set(1, { id: 1, title: "Old pack", total: "100.00", time: orderTime(w.clock.now - 3 * 86_400_000), firstName: "Old", lastName: "Buyer" });
  await seed(w.d);
  w.store.items.delete("order#1|snap"); // even if the seed missed it, it's older than the start
  w.clock.now += 60_000;
  w.orders.set(2, { id: 2, title: "5 Session Pack", total: "250.00", time: orderTime(w.clock.now), firstName: "Sam", lastName: "Buyer", email: "sam@example.com", status: "completed" });
  const body = "action=order.completed&id=2";
  await webhook(w.d, body, sign(body));
  w.clock.now += 10 * 60_000;
  await reconcile(w.d);
  await processOrder(w.d, 2, "check");
  assert.deepEqual(subjects(w), ["New sale: 5 Session Pack, Sam Buyer, $250"]);
  assert.equal(w.outbox[0].replyTo, "sam@example.com");
});

test("SES reports: delivered and bounced are recorded on the email", async () => {
  const w = world();
  await seed(w.d);
  w.clock.now += 60_000;
  w.book({ id: 26 });
  await hook(w, "scheduled", 26);
  const id = w.outbox[0].id;
  const mail = { messageId: id, timestamp: new Date(w.clock.now).toISOString() };
  await sesEvent(w.d, { eventType: "Delivery", mail, delivery: { recipients: ["studio@example.com"] } });
  await sesEvent(w.d, { eventType: "Bounce", mail, bounce: { bounceType: "Permanent", bouncedRecipients: [{ emailAddress: "copy@example.com" }] } });
  const e = w.store.items.get("appt#26|email#new#1#studio") as EmailItem;
  assert.equal(e.status, "delivered");
  assert.deepEqual(e.delivery, { "studio@example.com": "delivered", "copy@example.com": "bounced" });
  assert.ok(w.metrics.includes("EmailBounced"));
  // A report that arrives before the send is recorded is retried while young, dropped when old.
  await assert.rejects(() => sesEvent(w.d, { eventType: "Delivery", mail: { messageId: "unknown", timestamp: mail.timestamp }, delivery: { recipients: ["x@example.com"] } }));
  w.clock.now += HOUR;
  await sesEvent(w.d, { eventType: "Delivery", mail: { messageId: "unknown", timestamp: mail.timestamp }, delivery: { recipients: ["x@example.com"] } });
});

test("SES reports: the log says why an email bounced, with the address shortened", async () => {
  const w = world();
  await seed(w.d);
  w.clock.now += 60_000;
  w.book({ id: 27 });
  await hook(w, "scheduled", 27);
  const lines: string[] = [];
  w.d.log.error = (...a: unknown[]) => void lines.push(a.join(" "));
  const mail = { messageId: w.outbox[0].id, timestamp: new Date(w.clock.now).toISOString() };
  const diagnosticCode = "smtp; 552 5.2.2 <studio@example.com>: mailbox full";
  await sesEvent(w.d, { eventType: "Bounce", mail, bounce: { bounceType: "Transient", bounceSubType: "MailboxFull", bouncedRecipients: [{ emailAddress: "studio@example.com", status: "5.2.2", diagnosticCode }] } });
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^email not delivered soft-bounced appt#27 .* reason: Transient\/MailboxFull \| 5\.2\.2 \| smtp; 552 5\.2\.2 <s…@example\.com>: mailbox full$/);
  assert.ok(!lines[0].includes("studio@example.com"));
  // Kept on the email too, for the studio's Emails page.
  const e = w.store.items.get("appt#27|email#new#1#studio") as EmailItem;
  assert.deepEqual(e.log?.map((l) => [l.status, l.reason]), [["soft-bounced", "Transient/MailboxFull | 5.2.2 | smtp; 552 5.2.2 <s…@example.com>: mailbox full"]]);
});

test("sent again from the Emails page: same email, corrected address, a line on top, tracked by itself, once a minute", async () => {
  const w = world();
  await seed(w.d);
  w.clock.now += 60_000;
  w.book({ id: 29 });
  await hook(w, "scheduled", 29);
  const before = w.outbox.length;
  const sk = "email#new#1#studio";
  assert.deepEqual(await resend(w.d, "appt#29", "email#none", ["a@example.com"]), { ok: false, error: "missing" });
  assert.deepEqual(await resend(w.d, "appt#29", sk, ["not an address"]), { ok: false, error: "address" });
  assert.equal(w.outbox.length, before);
  const r = await resend(w.d, "appt#29", sk, [" right@example.com "], "Sorry, we had <the wrong> address.", "info@example.com");
  assert.equal(r.ok, true);
  assert.equal(w.outbox.length, before + 1);
  const was = w.store.items.get(`appt#29|${sk}`) as EmailItem, now = w.store.items.get(`appt#29|${r.sk}`) as EmailItem;
  assert.deepEqual([now.to, now.subject, now.status, now.again, now.by], [["right@example.com"], was.subject, "sent", sk, "info@example.com"]);
  assert.ok(now.html.includes("Sorry, we had &lt;the wrong&gt; address.") && now.text.startsWith("Sorry, we had <the wrong> address."));
  assert.deepEqual(was.to, ["studio@example.com"]);
  assert.equal((await resend(w.d, "appt#29", sk, ["right@example.com"])).error, "twice");
  w.clock.now += 60_000;
  // Sending the second one again still points back to the first.
  const third = await resend(w.d, "appt#29", r.sk!, ["right@example.com"]);
  assert.ok(third.ok && third.sk!.startsWith(`${sk}#again#`) && third.sk!.split("#again#").length === 2);
});

test("webhook health: missing or disabled webhooks are reported", async () => {
  const w = world();
  assert.equal((await webhookHealth(w.d)).ok, false);
  for (const event of ["appointment.scheduled", "appointment.rescheduled", "appointment.canceled", "appointment.changed", "order.completed"]) w.hooks.push({ event, target: w.d.cfg.webhookUrl, status: "active" });
  assert.deepEqual(await webhookHealth(w.d), { ok: true, text: "all on (5)" });
  w.hooks[1].status = "disabled";
  const h = await webhookHealth(w.d);
  assert.equal(h.ok, false);
  assert.match(h.text, /appointment.rescheduled/);
  assert.ok(w.metrics.includes("WebhookProblem"));
});

test("daily summary: yesterday's bookings, email problems and webhooks", async () => {
  const w = world();
  w.clock.now = Date.parse("2027-01-10T01:00:00Z"); // 9 am Perth, 10 Jan
  await seed(w.d);
  w.clock.now += 60_000;
  w.book({ id: 27 });
  await hook(w, "scheduled", 27);
  w.book({ id: 28 });
  w.failSends.n = 1;
  await hook(w, "scheduled", 28);
  w.clock.now = Date.parse("2027-01-10T23:00:00Z"); // 7 am Perth, 11 Jan
  w.failSends.n = 0;
  const r = await daily(w.d);
  assert.equal(r.day, "2027-01-10");
  assert.equal(r.events.length, 2);
  assert.equal(r.emails.problems.length, 1);
  const m = w.outbox.at(-1)!;
  assert.deepEqual(m.to, ["ops@example.com"]);
  assert.match(m.subject, /^StretchFLEX daily summary, 2027-01-10 \(needs a look\)$/);
  assert.match(m.text, /New booking: Jo Client/);
  // Once a day only.
  await daily(w.d);
  assert.equal(w.outbox.filter((x) => x.subject.startsWith("StretchFLEX daily")).length, 1);
});

test("while testing, client emails reach only the listed test address", async () => {
  const w = world({ clientEmails: true, clientOnlyTo: ["info+basecasetest1@basecasetech.com.au"] });
  await seed(w.d);
  w.clock.now += 60_000;
  w.book({ id: 40 }); // a real client
  w.book({ id: 41, firstName: "Basecasetest1", lastName: "Test", email: "Info+Basecasetest1@basecasetech.com.au" });
  await hook(w, "scheduled", 40);
  await hook(w, "scheduled", 41);
  const toClients = w.outbox.filter((m) => m.subject.startsWith("You're booked"));
  assert.equal(toClients.length, 1);
  assert.deepEqual(toClients[0].to, ["Info+Basecasetest1@basecasetech.com.au"]);
  assert.equal(w.outbox.filter((m) => m.subject.startsWith("New booking")).length, 2); // the studio hears of both
  // No reminder for the real client either.
  w.clock.now += 47 * HOUR; // both sessions now 25 hours away
  await reconcile(w.d);
  assert.deepEqual(w.outbox.filter((m) => m.subject.startsWith("Tomorrow")).map((m) => m.to[0]), ["Info+Basecasetest1@basecasetech.com.au"]);
  assert.equal(w.outbox.filter((m) => m.to[0] === "jo@example.com").length, 0);
});

test("the daily summary says when the 10-minute check, not a webhook, found a change", async () => {
  const w = world();
  w.clock.now = Date.parse("2027-01-10T01:00:00Z");
  await seed(w.d);
  w.clock.now += 60_000;
  w.book({ id: 42 });
  w.clock.now += 10 * 60_000;
  await reconcile(w.d);
  w.clock.now = Date.parse("2027-01-10T23:00:00Z");
  const r = await daily(w.d);
  assert.match(r.events[0].line, /found by the 10-minute check, not a webhook/);
});

test("self-test: Amazon's test mailboxes are logged, and their bounce raises no alarm", async () => {
  const w = world();
  const { selftest, emailLog } = await import("./notify");
  const r = await selftest(w.d);
  assert.deepEqual(r.sent, { delivered: "sent", bounce: "sent", complaint: "sent" });
  const ids = Object.fromEntries(w.outbox.map((m) => [m.to[0].split("@")[0], m.id]));
  const ts = new Date(w.clock.now).toISOString();
  await sesEvent(w.d, { eventType: "Delivery", mail: { messageId: ids.success, timestamp: ts }, delivery: { recipients: ["success@simulator.amazonses.com"] } });
  await sesEvent(w.d, { eventType: "Bounce", mail: { messageId: ids.bounce, timestamp: ts }, bounce: { bounceType: "Permanent", bouncedRecipients: [{ emailAddress: "bounce@simulator.amazonses.com" }] } });
  await sesEvent(w.d, { eventType: "Complaint", mail: { messageId: ids.complaint, timestamp: ts }, complaint: { complainedRecipients: [{ emailAddress: "complaint@simulator.amazonses.com" }] } });
  // The "delivered" report for the complaint arrives late: the complaint stands.
  await sesEvent(w.d, { eventType: "Delivery", mail: { messageId: ids.complaint, timestamp: ts }, delivery: { recipients: ["complaint@simulator.amazonses.com"] } });
  const log = await emailLog(w.d, r.key);
  assert.deepEqual(log.map((e) => e.status).sort(), ["bounced", "complaint", "delivered"]);
  assert.deepEqual(log.find((e) => e.email.includes("complaint"))!.delivery, { "complaint@simulator.amazonses.com": "complaint" });
  assert.ok(!w.metrics.includes("EmailBounced") && !w.metrics.includes("EmailComplaint"));
});

/* ─────────────── Therapists: women with Biljana, everyone else with Ray ─────────────── */

const REVIVE = 100593536; // a stretch session
const CAL = { biljana: 14862428, ray: 14862429, stretchflex: 14880151 };
const gender = (value: string) => [{ id: 3450295, name: "Your therapist", values: [{ fieldID: 19581389, name: "How do you describe your gender?", value }] }];
/** The questions the website asks after payment, as Acuity keeps them. */
const asked = (health = "None, test booking") => [
  { id: 3430292, name: "Before your session", values: [{ fieldID: 19463752, name: 'Any injuries, surgery or health conditions we should know about? (Write "None" if not)', value: health }, { fieldID: 19463753, name: "What would you like to work on?", value: "Hips" }] },
];

test("website booking: the calendar the gender step chose names the therapist, and survives a move to StretchFLEX", async () => {
  const w = world({ clientEmails: true, websiteSendsNew: false });
  await seed(w.d);
  w.clock.now += 60_000;
  const a = w.book({ id: 50, appointmentTypeID: REVIVE, calendarID: CAL.ray, calendar: "Ray", scheduledBy: API_USER, forms: asked() });
  await hook(w, "scheduled", 50);
  const booked = w.outbox.find((m) => m.subject.startsWith("You're booked"))!;
  assert.match(booked.text, /The Revive Stretch, 30 minutes, with Ray/);
  assert.match(w.outbox.find((m) => m.subject.startsWith("New booking"))!.text, /Therapist: Ray/);
  // The live server's unanswered check moves it to StretchFLEX: nothing sent, and Ray is remembered.
  w.appts.set(50, { ...a, calendarID: CAL.stretchflex, calendar: "StretchFLEX" });
  await hook(w, "changed", 50);
  assert.equal(w.outbox.length, 2);
  w.appts.set(50, { ...w.appts.get(50)!, datetime: acuityTime(w.clock.now + 96 * HOUR) });
  await hook(w, "rescheduled", 50);
  assert.match(w.outbox.find((m) => m.subject.startsWith("New time"))!.text, /with Ray/);
});

test("a gender answer applies the rule, and the studio is told when the calendar disagrees", async () => {
  const w = world({ clientEmails: true });
  await seed(w.d);
  w.clock.now += 60_000;
  w.book({ id: 51, appointmentTypeID: REVIVE, calendarID: CAL.ray, calendar: "Ray", forms: [...gender("Woman or female"), ...asked()] });
  await hook(w, "scheduled", 51);
  assert.match(w.outbox.find((m) => m.subject.startsWith("You're booked"))!.text, /with Biljana/);
  const studio = w.outbox.find((m) => m.subject.startsWith("New booking"))!;
  assert.match(studio.text, /Therapist: Biljana/);
  assert.match(studio.text, /Calendar: Ray \(should be Biljana\)/);
  assert.match(studio.text, /How do you describe your gender\?: Woman or female/);
});

test("booked in Acuity's scheduler: the client's email waits for the gender, the studio's for the questions", async () => {
  const w = world({ clientEmails: true });
  await seed(w.d);
  w.clock.now += 60_000;
  const a = w.book({ id: 52, appointmentTypeID: REVIVE, calendarID: CAL.ray, calendar: "Ray" });
  await hook(w, "scheduled", 52);
  assert.deepEqual(subjects(w), []);
  // The answers arrive (Acuity's "changed" webhook): both hear now, the client with the right therapist.
  w.clock.now += 2 * 60_000;
  w.appts.set(52, { ...a, forms: [...gender("Woman or female"), ...asked()], calendarID: CAL.biljana, calendar: "Biljana" });
  await hook(w, "changed", 52);
  const booked = w.outbox.filter((m) => m.subject.startsWith("You're booked"));
  assert.equal(booked.length, 1);
  assert.match(booked[0].text, /with Biljana/);
  const studio = w.outbox.filter((m) => m.subject.startsWith("New booking"));
  assert.equal(studio.length, 1);
  assert.match(studio[0].text, /Therapist: Biljana/);
  assert.match(studio[0].text, /Any injuries, surgery or health conditions we should know about\?: None, test booking/);
  await hook(w, "changed", 52);
  await reconcile(w.d);
  assert.equal(w.outbox.length, 2);
});

test("no gender answer within 2 minutes: the client's email goes without a name", async () => {
  const w = world({ clientEmails: true });
  await seed(w.d);
  w.clock.now += 60_000;
  const a = w.book({ id: 53, appointmentTypeID: REVIVE, calendarID: CAL.ray, calendar: "Ray" });
  await hook(w, "scheduled", 53);
  w.clock.now += 60_000;
  w.appts.set(53, { ...a, calendarID: CAL.stretchflex, calendar: "StretchFLEX" }); // the unanswered check moved it
  await reconcile(w.d);
  assert.equal(w.outbox.filter((m) => m.subject.startsWith("You're booked")).length, 0);
  w.clock.now += 2 * 60_000;
  await reconcile(w.d);
  const booked = w.outbox.filter((m) => m.subject.startsWith("You're booked"));
  assert.equal(booked.length, 1);
  assert.doesNotMatch(booked[0].text, /with (Ray|Biljana)/);
  assert.match(booked[0].text, /We'll be in touch to confirm your therapist/);
});

test("the studio's own booking on Biljana's calendar names Biljana at once", async () => {
  const w = world({ clientEmails: true });
  await seed(w.d);
  w.clock.now += 60_000;
  w.book({ id: 54, appointmentTypeID: REVIVE, calendarID: CAL.biljana, calendar: "Biljana", scheduledBy: "stretchflexperth@gmail.com" });
  await hook(w, "scheduled", 54);
  assert.deepEqual(subjects(w).map((s) => s.split(":")[0]), ["You're booked"]);
  assert.match(w.outbox[0].text, /with Biljana/);
});

test("the booked email carries a calendar file and a Google Calendar link", async () => {
  const w = world({ clientEmails: true });
  await seed(w.d);
  w.clock.now += 60_000;
  w.book({ id: 55, appointmentTypeID: REVIVE, calendarID: CAL.ray, calendar: "Ray", scheduledBy: "stretchflexperth@gmail.com", datetime: "2027-01-20T10:30:00+0800" });
  await hook(w, "scheduled", 55);
  const m = w.outbox[0];
  const ics = m.attachments?.[0];
  assert.equal(ics?.name, "stretchflex-booking.ics");
  assert.match(ics!.content, /UID:acuity-55@stretchflex\.au/);
  assert.match(ics!.content, /DTSTART:20270120T023000Z\r\nDTEND:20270120T030000Z/);
  assert.match(m.html, /calendar\.google\.com\/calendar\/render\?action=TEMPLATE/);
  assert.match(m.subject, /^You're booked: The Revive Stretch, Wed 20 Jan at 10:30 am$/);
});

test("no reminder for a session booked within 26 hours of it", async () => {
  const w = world({ clientEmails: true });
  await seed(w.d);
  w.clock.now += 60_000;
  w.book({ id: 56, scheduledBy: "stretchflexperth@gmail.com", datetime: acuityTime(w.clock.now + 20 * HOUR) });
  await hook(w, "scheduled", 56);
  assert.match(w.outbox[0].text, /Online changes close 24 hours before a session/);
  w.clock.now += 10 * 60_000;
  await reconcile(w.d);
  assert.equal(w.outbox.filter((m) => m.subject.startsWith("Tomorrow") || m.subject.startsWith("Today")).length, 0);
});

test("test mode: every email carries a bold TEST bar at the top, and real ones never do", () => {
  const a = { id: 77, datetime: "2027-01-14T10:30:00+0800", datetimeCreated: "2027-01-10T19:00:00-0600", calendarID: 14862428, appointmentTypeID: 100593536, duration: "30", firstName: "Basecasetest1", lastName: "Test", email: "t@example.com", confirmationPage: "https://app.acuityscheduling.com/schedule.php?owner=1&action=appt&id%5B%5D=77" } as Appt;
  const real = clientBooked(a, { therapist: "Biljana", nowMs: Date.parse("2027-01-11T01:00:00Z"), by: "client" });
  assert.doesNotMatch(real.html + real.text, /TEST EMAIL/);
  const t = testMark(real);
  assert.match(t.html, /<body[^>]*><table[^>]*background:#ef4036[^>]*><tr><td[^>]*font:700[^>]*>TEST EMAIL: not a real booking/);
  assert.match(t.text, /^\*\*\* TEST EMAIL: not a real booking/);
  assert.equal(t.subject, real.subject);
});

test("a client booking on Acuity's page that Acuity put on Ray's calendar is never named Ray", async () => {
  const w = world({ clientEmails: true });
  await seed(w.d);
  w.clock.now += 60_000;
  w.book({ id: 78, appointmentTypeID: REVIVE, calendarID: CAL.ray, calendar: "Ray", certificate: "BASECASETEST100" }); // paid by code: the live check doesn't move it
  await hook(w, "scheduled", 78);
  assert.equal(w.outbox.length, 0);
  w.clock.now += 11 * 60_000;
  await reconcile(w.d);
  const studio = w.outbox.find((m) => m.subject.startsWith("New booking"))!;
  assert.match(studio.text, /Not known yet \(no gender answer\)/);
  assert.match(studio.text, /Acuity chose this calendar: please confirm the therapist with the client/);
  assert.match(studio.text, /Not answered online yet: the health and focus questions\. If they answer them online, the answers come to you in another email; if not, please ask them at the session\./);
  const booked = w.outbox.filter((m) => m.subject.startsWith("You're booked"));
  assert.equal(booked.length, 1);
  assert.doesNotMatch(booked[0].text + booked[0].html, /with (Ray|Biljana)|Your therapist: (Ray|Biljana)/);
  assert.match(booked[0].text, /We'll be in touch to confirm your therapist/);
});

/* ─────────────── The studio's "New booking": at once, never waiting for the questions ─────────────── */

test("website booking: the studio's New booking goes at once; answers given later come as their own email", async () => {
  const w = world({ clientEmails: true, websiteSendsNew: false });
  await seed(w.d);
  w.clock.now += 60_000;
  const a = w.book({ id: 80, appointmentTypeID: REVIVE, calendarID: CAL.biljana, calendar: "Biljana", scheduledBy: API_USER });
  await hook(w, "scheduled", 80);
  assert.deepEqual(subjects(w).map((s) => s.split(":")[0]).sort(), ["New booking", "You're booked"]); // both at once
  assert.match(w.outbox.find((m) => m.subject.startsWith("New booking"))!.text, /Not answered online yet/);
  w.clock.now += 30 * 60_000;
  w.appts.set(80, { ...a, forms: [...gender("Woman or female"), ...asked()] });
  await hook(w, "changed", 80);
  const answers = w.outbox.filter((m) => m.subject.startsWith("Answers"));
  assert.equal(answers.length, 1);
  assert.match(answers[0].text, /What would you like to work on\?: Hips/);
  await reconcile(w.d);
  await hook(w, "changed", 80);
  assert.equal(w.outbox.length, 3);
});

test("answers never come: the studio's New booking went at once and asks them to ask at the session", async () => {
  const w = world({ clientEmails: true, websiteSendsNew: false });
  await seed(w.d);
  w.clock.now += 60_000;
  w.book({ id: 81, appointmentTypeID: REVIVE, calendarID: CAL.ray, calendar: "Ray", scheduledBy: API_USER });
  await hook(w, "scheduled", 81);
  const studio = w.outbox.filter((m) => m.subject.startsWith("New booking"));
  assert.equal(studio.length, 1);
  assert.match(studio[0].text, /Not answered online yet/);
  w.clock.now += 20 * 60_000;
  await reconcile(w.d);
  await reconcile(w.d);
  assert.equal(w.outbox.filter((m) => m.subject.startsWith("New booking") || m.subject.startsWith("Answers")).length, 1);
});

test("moved soon after booking: the studio gets New booking, then Rescheduled; the client You're booked, then New time", async () => {
  const w = world({ clientEmails: true, websiteSendsNew: false });
  await seed(w.d);
  w.clock.now += 60_000;
  const a = w.book({ id: 82, appointmentTypeID: REVIVE, calendarID: CAL.ray, calendar: "Ray", scheduledBy: API_USER });
  await hook(w, "scheduled", 82);
  w.clock.now += 60_000;
  const later = acuityTime(w.clock.now + 120 * HOUR);
  w.appts.set(82, { ...a, datetime: later });
  await hook(w, "rescheduled", 82);
  w.clock.now += 10 * 60_000;
  await reconcile(w.d);
  assert.deepEqual(w.outbox.map((m) => `${m.to[0]} ${m.subject.split(":")[0]}`).sort(), [
    "jo@example.com New time",
    "jo@example.com You're booked",
    "studio@example.com New booking",
    "studio@example.com Rescheduled",
  ]);
  assert.match(w.outbox.find((m) => m.subject.startsWith("Rescheduled"))!.subject, new RegExp(T_SHORT(later)));
});

test("cancelled while both emails wait for the therapist: the studio is still told (a paid booking may need a refund), and so is the client", async () => {
  const w = world({ clientEmails: true, websiteSendsNew: false });
  await seed(w.d);
  w.clock.now += 60_000;
  const a = w.book({ id: 83, appointmentTypeID: REVIVE, calendarID: CAL.ray, calendar: "Ray" }); // booked on Acuity's page: no gender answer yet
  await hook(w, "scheduled", 83);
  assert.equal(w.outbox.length, 0);
  w.clock.now += 60_000;
  w.appts.set(83, { ...a, canceled: true });
  await hook(w, "canceled", 83);
  w.clock.now += 15 * 60_000;
  await reconcile(w.d);
  assert.deepEqual(w.outbox.map((m) => `${m.to[0]} ${m.subject.split(":")[0]}`), ["studio@example.com Cancelled", "jo@example.com Cancelled"]);
  const studio = w.outbox.find((m) => m.to[0] === "studio@example.com")!;
  assert.match(studio.text, /cancelled it within minutes, before its New booking email went to you/);
  assert.deepEqual(studio.bcc, ["copy@example.com"]);
  assert.equal(w.outbox.filter((m) => m.subject.startsWith("New booking")).length, 0, "no New booking afterwards");
});

test("booked, moved and cancelled within two minutes, client emails off (the live set-up): the studio gets one Cancelled, with the copy", async () => {
  const w = world({ websiteSendsNew: false });
  await seed(w.d);
  w.clock.now += 60_000;
  const a = w.book({ id: 89, appointmentTypeID: REVIVE, calendarID: CAL.ray, calendar: "Ray", certificate: "TEST100-K7QX", paid: "no", amountPaid: "0.00" });
  await hook(w, "scheduled", 89);
  w.clock.now += 80_000;
  w.appts.set(89, { ...a, datetime: acuityTime(w.clock.now + 100 * HOUR) });
  await hook(w, "rescheduled", 89);
  w.clock.now += 20_000;
  w.appts.set(89, { ...w.appts.get(89)!, canceled: true });
  await hook(w, "canceled", 89);
  w.clock.now += 15 * 60_000;
  await reconcile(w.d);
  assert.deepEqual(w.outbox.map((m) => `${m.to[0]} ${m.subject.split(":")[0]}`), ["studio@example.com Cancelled"]);
  assert.match(w.outbox[0].text, /Code TEST100-K7QX/);
  assert.deepEqual(w.outbox[0].bcc, ["copy@example.com"]);
});

test("a website booking whose therapist answer arrives seconds later: both emails name the therapist", async () => {
  const w = world({ clientEmails: true, websiteSendsNew: false });
  await seed(w.d);
  w.clock.now += 60_000;
  const a = w.book({ id: 79, appointmentTypeID: REVIVE, calendarID: CAL.biljana, calendar: "Biljana" }); // made in the Acuity frame
  await hook(w, "scheduled", 79);
  assert.equal(w.outbox.length, 0, "both wait for the therapist answer");
  w.clock.now += 5_000;
  w.appts.set(79, { ...a, forms: gender("Woman or female") }); // the website saves it after payment
  await hook(w, "changed", 79);
  assert.deepEqual(w.outbox.map((m) => m.subject.split(":")[0]).sort(), ["New booking", "You're booked"]);
  assert.match(w.outbox.find((m) => m.subject.startsWith("New booking"))!.text, /Therapist: Biljana/);
  assert.match(w.outbox.find((m) => m.subject.startsWith("You're booked"))!.text, /with Biljana/);
});

/* The follow-up look: a booking waiting for its therapist is looked at again when the wait ends. */

/** The world, with the follow-up looks it arranges recorded (not run: each test runs them). */
function withLater(cfg: Partial<Config> = {}) {
  const w = world(cfg);
  const later: { id: string; at: number }[] = [];
  w.d.later = async (id, at) => void later.push({ id, at });
  /** Runs a follow-up look; its waits move the clock on. */
  const run = (l: { id: string; at: number }) => followUp(w.d, l.id, l.at, async (ms) => void (w.clock.now += ms));
  return { w, later, run };
}

test("a booking made on Acuity's own page: both emails go when the 2 minutes are up, not at the next 10-minute check", async () => {
  const { w, later, run } = withLater({ clientEmails: true, websiteSendsNew: false });
  await seed(w.d);
  w.clock.now += 60_000;
  const made = w.clock.now;
  w.book({ id: 201, appointmentTypeID: REVIVE, calendarID: CAL.ray, calendar: "Ray" }); // Acuity chose whoever was free
  await hook(w, "scheduled", 201);
  await hook(w, "changed", 201); // Acuity often sends both at once
  assert.equal(w.outbox.length, 0, "both wait for the therapist answer");
  assert.deepEqual(later, [{ id: "201", at: made + 2 * 60_000 + FOLLOW_UP_SLACK_MS }], "one follow-up look, arranged once");
  const r = await run(later[0]);
  assert.equal(r.emails, 2);
  assert.equal(w.clock.now, later[0].at, "sent the moment the wait was over");
  assert.deepEqual(subjects(w).map((s) => s.split(":")[0]).sort(), ["New booking", "You're booked"]);
  const booked = w.outbox.find((m) => m.subject.startsWith("You're booked"))!;
  assert.match(booked.text, /We'll be in touch to confirm your therapist/);
  assert.doesNotMatch(booked.text + booked.html, /gender/i, "the client never sees the word");
  assert.match(w.outbox.find((m) => m.subject.startsWith("New booking"))!.text, /Acuity chose this calendar: please confirm the therapist with the client/);
  w.clock.now += 10 * 60_000;
  await reconcile(w.d);
  assert.equal(w.outbox.length, 2, "the 10-minute check sends nothing again");
});

test("a website booking: its emails go when the answer arrives, and the follow-up look finds nothing to do", async () => {
  const { w, later, run } = withLater({ clientEmails: true, websiteSendsNew: false });
  await seed(w.d);
  w.clock.now += 60_000;
  const a = w.book({ id: 202, appointmentTypeID: REVIVE, calendarID: CAL.biljana, calendar: "Biljana" });
  await hook(w, "scheduled", 202);
  assert.equal(later.length, 1);
  w.clock.now += 4_000;
  w.appts.set(202, { ...a, forms: gender("Woman or female") });
  await hook(w, "changed", 202);
  assert.equal(w.outbox.length, 2);
  const start = w.clock.now;
  const r = await run(later[0]);
  assert.deepEqual(r, { note: "nothing waiting", emails: 0 });
  assert.equal(w.clock.now, start, "it stopped at once");
  assert.equal(w.outbox.length, 2);
});

test("cancelled while waiting for the therapist: the follow-up look sends nothing more", async () => {
  const { w, later, run } = withLater({ clientEmails: true, websiteSendsNew: false });
  await seed(w.d);
  w.clock.now += 60_000;
  const a = w.book({ id: 203, appointmentTypeID: REVIVE, calendarID: CAL.ray, calendar: "Ray" });
  await hook(w, "scheduled", 203);
  w.clock.now += 30_000;
  w.appts.set(203, { ...a, canceled: true });
  await hook(w, "canceled", 203);
  const sent = w.outbox.length;
  await run(later[0]);
  assert.equal(w.outbox.length, sent);
});

test("a follow-up look while the answer is still coming waits, then looks once", async () => {
  const { w, later } = withLater({ clientEmails: true, websiteSendsNew: false });
  await seed(w.d);
  w.clock.now += 60_000;
  const a = w.book({ id: 204, appointmentTypeID: REVIVE, calendarID: CAL.ray, calendar: "Ray" });
  await hook(w, "scheduled", 204);
  const waits: number[] = [];
  let answered = false;
  const r = await followUp(w.d, later[0].id, later[0].at, async (ms) => {
    waits.push(ms);
    w.clock.now += ms;
    if (!answered && w.clock.now - Date.parse("2027-01-10T01:01:00Z") > 40_000) {
      answered = true;
      w.appts.set(204, { ...a, forms: gender("Man or male") }); // arrives late, at about 45 s
      await hook(w, "changed", 204);
    }
  });
  assert.deepEqual(r, { note: "nothing waiting", emails: 0 });
  assert.ok(waits.every((ms) => ms <= 15_000), "checks every 15 seconds");
  assert.match(w.outbox.find((m) => m.subject.startsWith("You're booked"))!.text, /with Ray/);
});

test("a follow-up look too far ahead is left to the 10-minute check", async () => {
  const { w } = withLater();
  const r = await followUp(w.d, "205", w.clock.now + 10 * 60_000, async () => assert.fail("must not wait"));
  assert.match(r.note, /10-minute check/);
});

test("the studio's own bookings never wait for answers", async () => {
  const w = world({ clientEmails: true });
  await seed(w.d);
  w.clock.now += 60_000;
  w.book({ id: 84, appointmentTypeID: REVIVE, calendarID: CAL.ray, calendar: "Ray", scheduledBy: "stretchflexperth@gmail.com" });
  await hook(w, "scheduled", 84);
  assert.deepEqual(subjects(w).map((s) => s.split(":")[0]), ["You're booked"]);
  assert.doesNotMatch(w.outbox[0].text, /Not answered online yet/);
});

/** "Tue 5 Jan" for an Acuity time, as the subjects write it. */
function T_SHORT(acuity: string) {
  const d = new Date(Date.parse(acuity.replace(/([+-]\d{2})(\d{2})$/, "$1:$2")));
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Perth", weekday: "short", day: "numeric", month: "short" }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.weekday} ${p.day} ${p.month}`;
}

test("a client who books on Acuity's page and cancels within minutes still gets Cancelled; so does the studio, though its New booking never went", async () => {
  const w = world({ clientEmails: true });
  await seed(w.d);
  w.clock.now += 60_000;
  const a = w.book({ id: 85, appointmentTypeID: REVIVE, calendarID: CAL.biljana, calendar: "Biljana", certificate: "BASECASETEST100" });
  await hook(w, "scheduled", 85);
  assert.equal(w.outbox.length, 0); // both emails wait: the client's for the gender, the studio's for the questions
  w.clock.now += 60_000;
  w.appts.set(85, { ...a, canceled: true });
  await hook(w, "canceled", 85);
  w.clock.now += 15 * 60_000;
  await reconcile(w.d);
  assert.deepEqual(w.outbox.map((m) => `${m.to[0]} ${m.subject.split(":")[0]}`), ["studio@example.com Cancelled", "jo@example.com Cancelled"]);
});

test("client emails carry the booking reference and a one-click link to their bookings; the studio's never do", async () => {
  const w = world({ clientEmails: true, siteOrigin: "https://test.example.com/" });
  await seed(w.d);
  w.clock.now += 60_000;
  const a = w.book({ id: 86, scheduledBy: "stretchflexperth@gmail.com" });
  await hook(w, "scheduled", 86);
  const link = `https://test.example.com/my-bookings?r=86&k=${bookingToken(KEY, 86)}`;
  const booked = w.outbox.find((m) => m.subject.startsWith("You're booked"))!;
  assert.match(booked.text, /Booking reference: 86/);
  assert.ok(booked.text.includes(`Your bookings: ${link}`));
  assert.ok(booked.html.includes(link.replace(/&/g, "&amp;")));
  assert.match(booked.html, /See your bookings/);
  assert.ok(tokenMatches(KEY, 86, new URL(link).searchParams.get("k")!)); // the bookings page accepts it
  assert.ok(!tokenMatches(KEY, 87, new URL(link).searchParams.get("k")!)); // and only for this booking
  assert.ok(!tokenMatches("another-key", 86, new URL(link).searchParams.get("k")!));

  w.appts.set(86, { ...a, canceled: true });
  await hook(w, "canceled", 86);
  const studio = w.outbox.filter((m) => m.to[0] === "studio@example.com");
  assert.ok(studio.length > 0);
  for (const m of studio) assert.ok(!m.html.includes("my-bookings") && !m.text.includes("my-bookings"));
  assert.ok(w.outbox.find((m) => m.to[0] === "jo@example.com" && m.subject.startsWith("Cancelled"))!.text.includes(link));
});

test("answers given on the questions page after the studio's email: the studio gets them once; the client's email links to the questions", async () => {
  const w = world({ clientEmails: true, siteOrigin: "https://test.example.com" });
  await seed(w.d);
  w.clock.now += 60_000;
  const a = w.book({ id: 88, appointmentTypeID: REVIVE, calendarID: CAL.biljana, calendar: "Biljana", scheduledBy: "stretchflexperth@gmail.com", forms: [] });
  await hook(w, "scheduled", 88);
  const booked = w.outbox.find((m) => m.subject.startsWith("You're booked"))!;
  const questions = `https://test.example.com/before-your-session?r=88&k=${bookingToken(KEY, 88)}`;
  assert.ok(booked.text.includes(questions), "the client's email links to the questions");
  assert.ok(booked.html.includes(questions.replace(/&/g, "&amp;")));
  assert.match(booked.html, /Help your therapist prepare/);
  assert.doesNotMatch(booked.text + booked.html, /gender/i); // never asked of a client

  // A client's booking (not the studio's) on Acuity's page: the studio's email went without answers.
  const b = w.book({ id: 89, appointmentTypeID: REVIVE, calendarID: CAL.biljana, calendar: "Biljana", forms: [{ id: 3430297, name: "Your therapist", values: [{ fieldID: 19581389, value: "Woman or female" }] }] });
  await hook(w, "scheduled", 89);
  w.clock.now += 11 * 60_000;
  await reconcile(w.d);
  const studioNew = w.outbox.filter((m) => m.to[0] === "studio@example.com" && m.subject.startsWith("New booking") && m.text.includes("Acuity booking: 89"));
  assert.equal(studioNew.length, 1);
  assert.match(studioNew[0].text, /Not answered online yet/);

  // Days later they answer on the questions page: Acuity's "changed" webhook brings it.
  w.clock.now += 2 * 24 * HOUR;
  w.appts.set(89, { ...w.appts.get(89)!, forms: [...asked("Sore left knee"), ...(b.forms ?? [])] });
  await hook(w, "changed", 89);
  await hook(w, "changed", 89); // a second webhook for the same change sends nothing more
  await reconcile(w.d);
  const answers = w.outbox.filter((m) => m.subject.startsWith("Answers"));
  assert.equal(answers.length, 1);
  assert.equal(answers[0].to[0], "studio@example.com");
  assert.match(answers[0].text, /Sore left knee/);
  assert.equal(w.outbox.filter((m) => m.to[0] === "jo@example.com" && m.subject.startsWith("Answers")).length, 0);

  // The studio's own booking: its answers never come by email (they're on the booking it made).
  w.appts.set(88, { ...a, forms: asked("None") });
  await hook(w, "changed", 88);
  assert.equal(w.outbox.filter((m) => m.subject.startsWith("Answers")).length, 1);
});

test("the questions link is left out once the questions are answered", async () => {
  const w = world({ clientEmails: true });
  await seed(w.d);
  w.clock.now += 60_000;
  w.book({ id: 90, appointmentTypeID: REVIVE, calendarID: CAL.ray, calendar: "Ray", scheduledBy: "stretchflexperth@gmail.com", forms: asked() });
  await hook(w, "scheduled", 90);
  const booked = w.outbox.find((m) => m.subject.startsWith("You're booked"))!;
  assert.ok(!booked.text.includes("before-your-session"));
  assert.doesNotMatch(booked.html, /Help your therapist prepare/);
});

test("cancelled: no reminder afterwards, whether the webhook came or only the check saw it", async () => {
  const w = world({ clientEmails: true });
  await seed(w.d);
  w.clock.now += 60_000;
  const a = w.book({ id: 90, scheduledBy: "stretchflexperth@gmail.com" });
  const b = w.book({ id: 91, scheduledBy: "stretchflexperth@gmail.com", email: "sam@example.com" });
  await hook(w, "scheduled", 90);
  await hook(w, "scheduled", 91);
  w.appts.set(90, { ...a, canceled: true });
  await hook(w, "canceled", 90);
  w.appts.set(91, { ...b, canceled: true }); // its webhook never arrives
  w.clock.now += 47 * HOUR; // 25 hours before both sessions
  await reconcile(w.d);
  await reconcile(w.d);
  assert.deepEqual(w.outbox.filter((m) => m.to[0] !== "studio@example.com").map((m) => `${m.to[0]} ${m.subject.split(":")[0]}`), [
    "jo@example.com You're booked",
    "sam@example.com You're booked",
    "jo@example.com Cancelled",
    "sam@example.com Cancelled",
  ]);
});

test("a time the live site holds while the client pays gets no reminder, even within 26 hours", async () => {
  const w = world({ clientEmails: true });
  await seed(w.d);
  w.clock.now += 60_000;
  w.book({ id: 92, scheduledBy: API_USER, paid: "no", amountPaid: "0.00", datetime: acuityTime(w.clock.now + 30 * HOUR) });
  await hook(w, "scheduled", 92);
  w.clock.now += 5 * HOUR; // 25 hours before the session, booked 30 hours before it: a reminder would be due
  await reconcile(w.d);
  assert.equal(w.outbox.length, 0);
});

test("once the hold flow is gone (WebsiteHolds=no): a booking made with the website's Acuity login is emailed like any other", async () => {
  const w = world({ clientEmails: true, websiteSendsNew: false, websiteHolds: false });
  await seed(w.d);
  w.clock.now += 60_000;
  const a = w.book({ id: 93, scheduledBy: API_USER, paid: "no", amountPaid: "0.00", type: "Lymphatic Drainage" });
  await hook(w, "scheduled", 93);
  assert.deepEqual(w.outbox.map((m) => `${m.to[0]} ${m.subject.split(":")[0]}`).sort(), ["jo@example.com You're booked", "studio@example.com New booking"]);
  w.appts.set(93, { ...a, canceled: true });
  await hook(w, "canceled", 93);
  assert.deepEqual(w.outbox.slice(2).map((m) => `${m.to[0]} ${m.subject.split(":")[0]}`).sort(), ["jo@example.com Cancelled", "studio@example.com Cancelled"]);
});

test("moved after its reminder: one reminder for the new time, none if the new time is within 26 hours", async () => {
  const w = world({ clientEmails: true });
  await seed(w.d);
  w.clock.now += 60_000;
  const a = w.book({ id: 94, scheduledBy: "stretchflexperth@gmail.com" });
  await hook(w, "scheduled", 94);
  w.clock.now += 47 * HOUR;
  await reconcile(w.d);
  const reminders = () => w.outbox.filter((m) => /^(Tomorrow|Today)/.test(m.subject)).length;
  assert.equal(reminders(), 1);
  w.appts.set(94, { ...a, datetime: acuityTime(w.clock.now + 72 * HOUR) }); // moved three days on
  await hook(w, "rescheduled", 94);
  w.clock.now += 47 * HOUR;
  await reconcile(w.d);
  assert.equal(reminders(), 2);
  w.appts.set(94, { ...w.appts.get(94)!, datetime: acuityTime(w.clock.now + 10 * HOUR) }); // and then to later today
  await hook(w, "rescheduled", 94);
  await reconcile(w.d);
  assert.equal(reminders(), 2, "no day-before reminder: the new time is under 26 hours away");
  w.clock.now += 8 * HOUR + 10 * 60_000;
  await reconcile(w.d);
  assert.equal(reminders(), 3, "the same-day one, about 2 hours before");
  assert.match(w.outbox.at(-1)!.subject, /^Today at/);
});

/* Reminders on the day, for sessions booked less than a day ahead. */

test("booked 10 hours ahead: no day-before reminder, one on the day about 2 hours before", async () => {
  const w = world({ clientEmails: true });
  await seed(w.d);
  w.clock.now += 60_000;
  w.book({ id: 95, datetime: acuityTime(w.clock.now + 10 * HOUR) });
  await hook(w, "scheduled", 95);
  const today = () => w.outbox.filter((m) => /^Today at/.test(m.subject));
  for (let i = 0; i < 47; i++) {
    w.clock.now += 10 * 60_000; // every check up to about 2 hours before
    await reconcile(w.d);
  }
  assert.equal(today().length, 0, "nothing until 2 hours before");
  w.clock.now += 10 * 60_000;
  await reconcile(w.d);
  assert.equal(today().length, 1);
  assert.deepEqual(w.outbox.find((m) => /^Today at/.test(m.subject))!.to, ["jo@example.com"]);
  w.clock.now += 30 * 60_000;
  await reconcile(w.d);
  assert.equal(today().length, 1, "once");
});

test("booked under 6 hours ahead: no reminder at all (the booked email has just gone)", async () => {
  const w = world({ clientEmails: true });
  await seed(w.d);
  w.clock.now += 60_000;
  w.book({ id: 96, datetime: acuityTime(w.clock.now + 4 * HOUR) });
  await hook(w, "scheduled", 96);
  for (let i = 0; i < 20; i++) {
    w.clock.now += 10 * 60_000;
    await reconcile(w.d);
  }
  assert.equal(w.outbox.filter((m) => /^(Today|Tomorrow) at/.test(m.subject)).length, 0);
});

test("booked days ahead: the day-before reminder only, no second one on the day", async () => {
  const w = world({ clientEmails: true });
  await seed(w.d);
  w.clock.now += 60_000;
  w.book({ id: 97, datetime: acuityTime(w.clock.now + 72 * HOUR) });
  await hook(w, "scheduled", 97);
  for (let i = 0; i < 70 * 6; i++) {
    w.clock.now += 10 * 60_000;
    await reconcile(w.d);
  }
  assert.equal(w.outbox.filter((m) => /^(Today|Tomorrow) at/.test(m.subject)).length, 1);
});

/* The Cancelled email's calendar file. */

test("the client's Cancelled email carries a calendar file that cancels the event added before", async () => {
  const w = world({ clientEmails: true });
  await seed(w.d);
  w.clock.now += 60_000;
  const a = w.book({ id: 98, scheduledBy: "stretchflexperth@gmail.com" });
  await hook(w, "scheduled", 98);
  const booked = w.outbox[0].attachments![0];
  assert.match(booked.content, /METHOD:PUBLISH[\s\S]*SEQUENCE:0[\s\S]*STATUS:CONFIRMED/);
  w.clock.now += HOUR;
  w.appts.set(98, { ...a, datetime: acuityTime(w.clock.now + 96 * HOUR) });
  await hook(w, "rescheduled", 98);
  w.clock.now += HOUR;
  w.appts.set(98, { ...w.appts.get(98)!, canceled: true });
  await hook(w, "canceled", 98);
  const m = w.outbox.find((x) => x.subject.startsWith("Cancelled") && x.to.includes("jo@example.com"))!;
  const ics = m.attachments?.[0];
  assert.equal(ics?.name, "stretchflex-cancelled.ics");
  assert.match(ics!.type, /method=CANCEL/);
  assert.match(ics!.content, /METHOD:CANCEL/);
  assert.match(ics!.content, /UID:acuity-98@stretchflex\.au/);
  assert.match(ics!.content, /SEQUENCE:2/, "after the booking (0) and one move (1)");
  assert.match(ics!.content, /STATUS:CANCELLED/);
  assert.match(ics!.content, /ORGANIZER;CN=StretchFLEX:mailto:info@stretchflex\.au/);
  assert.doesNotMatch(ics!.content, /VALARM/);
  assert.match(m.text, /Open the calendar file attached to cancel it there too/);
});

/* The follow-up after a session. */

const UNSUB = "https://notify.example/email";
/** A world with follow-ups on, a session booked for Tue 12 Jan 10:00 to 11:00 Perth, and its booked email gone. */
async function afterSession(cfg: Partial<Config> = {}) {
  const w = world({ clientEmails: true, followUps: true, unsubscribeBase: UNSUB, ...cfg });
  await seed(w.d);
  w.clock.now += 60_000;
  w.book({ id: 300, datetime: "2027-01-12T10:00:00+0800", duration: "60", calendarID: CAL.ray, calendar: "Ray", scheduledBy: "stretchflexperth@gmail.com" });
  await hook(w, "scheduled", 300);
  const followUps = () => w.outbox.filter((m) => m.subject.startsWith("Thanks for coming in"));
  return { w, followUps };
}

test("follow-ups are off unless switched on", async () => {
  const { w, followUps } = await afterSession({ followUps: false });
  w.clock.now = perthAt("2027-01-12", "14:00");
  await reconcile(w.d);
  assert.equal(followUps().length, 0);
});

test("the thank-you: 1 hour after the session starts, once, with a Google review, a Book button and an unsubscribe link", async () => {
  const { w, followUps } = await afterSession();
  w.clock.now = perthAt("2027-01-12", "10:50");
  await reconcile(w.d);
  assert.equal(followUps().length, 0, "not before 1 hour after it started (10:00)");
  w.clock.now = perthAt("2027-01-12", "11:00");
  await reconcile(w.d);
  assert.equal(followUps().length, 1);
  const m = followUps()[0];
  assert.equal(m.subject, "Thanks for coming in, Jo");
  assert.deepEqual(m.to, ["jo@example.com"]);
  assert.match(m.text, /Book your next session: https:\/\/stretchflex\.au\/book-your-session/);
  assert.match(m.html, /search\.google\.com\/local\/writereview\?placeid=ChIJeVqjE9GlMioRGoEGr-Y4_WI/);
  assert.ok(m.html.indexOf("Leave a Google review") < m.html.indexOf("Book your next session"), "the review is the main ask");
  assert.match(m.html, /Unsubscribe from these emails/);
  const unsub = m.headers?.find((h) => h.name === "List-Unsubscribe")?.value ?? "";
  assert.match(unsub, /^<https:\/\/notify\.example\/email\/unsubscribe\?h=[0-9a-f]{64}&t=[\w-]{24}>$/);
  assert.deepEqual(m.headers?.find((h) => h.name === "List-Unsubscribe-Post")?.value, "List-Unsubscribe=One-Click");
  assert.doesNotMatch(m.text + m.html, /jo@example\.com/, "the link carries a hash, not the address");
  w.clock.now = perthAt("2027-01-12", "15:00");
  await reconcile(w.d);
  assert.equal(followUps().length, 1, "once");
});

/** A world with follow-ups on and one session booked; n() counts the thank-yous sent. */
async function oneSession(id: number, datetime: string, duration: string) {
  const w = world({ clientEmails: true, followUps: true, unsubscribeBase: UNSUB });
  await seed(w.d);
  w.clock.now += 60_000;
  w.book({ id, datetime, duration, scheduledBy: "stretchflexperth@gmail.com" });
  await hook(w, "scheduled", id);
  const n = () => w.outbox.filter((m) => m.subject.startsWith("Thanks")).length;
  const at = async (day: string, t: string) => ((w.clock.now = perthAt(day, t)), await reconcile(w.d), n());
  return { w, n, at };
}

test("a 30-minute session: the thank-you goes 1 hour after it started, not as it ends", async () => {
  const { at } = await oneSession(306, "2027-01-12T10:00:00+0800", "30");
  assert.equal(await at("2027-01-12", "10:30"), 0, "ended, but not yet an hour since it started");
  assert.equal(await at("2027-01-12", "10:50"), 0);
  assert.equal(await at("2027-01-12", "11:00"), 1);
});

test("a session longer than an hour: the thank-you waits until it has ended", async () => {
  const { at } = await oneSession(307, "2027-01-12T10:00:00+0800", "74");
  assert.equal(await at("2027-01-12", "11:00"), 0, "an hour in, still on the table");
  assert.equal(await at("2027-01-12", "11:10"), 0);
  assert.equal(await at("2027-01-12", "11:20"), 1, "ended at 11:14");
});

test("the last Thursday session (6 pm) is thanked at 7 pm the same evening", async () => {
  const { at } = await oneSession(308, "2027-01-14T18:00:00+0800", "30");
  assert.equal(await at("2027-01-14", "18:50"), 0);
  assert.equal(await at("2027-01-14", "19:00"), 1);
});

test("a thank-you due after 8 pm goes the next morning at 8, not at night", async () => {
  const { at } = await oneSession(301, "2027-01-12T19:30:00+0800", "60");
  assert.equal(await at("2027-01-12", "20:30"), 0);
  assert.equal(await at("2027-01-12", "23:50"), 0);
  assert.equal(await at("2027-01-13", "07:50"), 0);
  assert.equal(await at("2027-01-13", "08:00"), 1);
});

test("a thank-you missed for more than 16 hours is dropped, not sent late (e.g. when first switched on)", async () => {
  const { at } = await oneSession(309, "2027-01-12T10:00:00+0800", "60");
  assert.equal(await at("2027-01-13", "09:00"), 0, "23 hours after it started");
  assert.equal(await at("2027-01-13", "12:00"), 0);
});

test("no follow-up for a cancelled session (a no-show is cancelled in Acuity too)", async () => {
  const { w, followUps } = await afterSession();
  w.appts.set(300, { ...w.appts.get(300)!, canceled: true });
  await hook(w, "canceled", 300);
  w.clock.now = perthAt("2027-01-12", "14:00");
  await reconcile(w.d);
  assert.equal(followUps().length, 0);
});

test("a client already booked again: the follow-up shows that session instead of a Book button", async () => {
  const { w, followUps } = await afterSession();
  w.book({ id: 302, datetime: "2027-01-19T10:00:00+0800", duration: "60", scheduledBy: "stretchflexperth@gmail.com" });
  await hook(w, "scheduled", 302);
  w.clock.now = perthAt("2027-01-12", "13:00");
  await reconcile(w.d);
  const m = followUps()[0];
  assert.match(m.text, /Your next session: .*Tuesday 19 January at 10:00 am\./);
  assert.doesNotMatch(m.text, /Book your next session/);
});

test("regulars get a follow-up at most once every 28 days", async () => {
  const { w, followUps } = await afterSession();
  w.clock.now = perthAt("2027-01-12", "13:00");
  await reconcile(w.d);
  w.book({ id: 303, datetime: "2027-01-19T10:00:00+0800", duration: "60", scheduledBy: "stretchflexperth@gmail.com" });
  await hook(w, "scheduled", 303);
  w.book({ id: 304, datetime: "2027-02-16T10:00:00+0800", duration: "60", scheduledBy: "stretchflexperth@gmail.com" });
  await hook(w, "scheduled", 304);
  w.clock.now = perthAt("2027-01-19", "13:00");
  await reconcile(w.d);
  assert.equal(followUps().length, 1, "a week later: none");
  w.clock.now = perthAt("2027-02-16", "13:00");
  await reconcile(w.d);
  assert.equal(followUps().length, 2, "five weeks later: one");
});

test("unsubscribe: the link alone changes nothing; confirming stops follow-ups; a bad link is refused", async () => {
  const { w, followUps } = await afterSession();
  w.clock.now = perthAt("2027-01-12", "13:00");
  await reconcile(w.d);
  const q = new URL(followUps()[0].headers!.find((h) => h.name === "List-Unsubscribe")!.value.slice(1, -1)).searchParams;
  const h = q.get("h")!, t = q.get("t")!;
  assert.equal(await unsubscribe(w.d, h, t.slice(0, -1) + (t.endsWith("A") ? "B" : "A"), true), "bad");
  assert.equal(await unsubscribe(w.d, "nothex", t, true), "bad");
  assert.equal(await unsubscribe(w.d, h, t, false), "ok", "opening the link (or a mail scanner) only shows the button");
  w.book({ id: 305, datetime: "2027-02-16T10:00:00+0800", duration: "60", scheduledBy: "stretchflexperth@gmail.com" });
  await hook(w, "scheduled", 305);
  assert.equal(await unsubscribe(w.d, h, t, true), "done");
  w.clock.now = perthAt("2027-02-16", "13:00");
  await reconcile(w.d);
  assert.equal(followUps().length, 1, "none after unsubscribing");
  assert.ok(w.outbox.some((m) => m.subject.startsWith("You're booked") && m.text.includes("16 Feb")), "booking emails still go");
});

/* The studio's day-before reminder: tomorrow's sessions in one email, from 5 pm Perth. */

const perthAt = (day: string, hhmm: string) => Date.parse(`${day}T${hhmm}:00+08:00`);

test("the studio's day-before list: one email from 5 pm, tomorrow's sessions in time order, none cancelled", async () => {
  const w = world({ studioTomorrow: true });
  w.clock.now = perthAt("2027-01-10", "09:00");
  w.book({ id: 100, firstName: "Late", lastName: "Morning", datetime: "2027-01-11T10:00:00+0800", calendar: "Ray", phone: "0412 345 678" });
  w.book({ id: 101, firstName: "Early", lastName: "Bird", datetime: "2027-01-11T08:30:00+0800" });
  w.book({ id: 102, firstName: "Gone", lastName: "Away", datetime: "2027-01-11T09:00:00+0800", canceled: true });
  w.book({ id: 103, firstName: "Next", lastName: "Week", datetime: "2027-01-12T09:00:00+0800" });
  w.book({ id: 104, firstName: "Owes", lastName: "Money", datetime: "2027-01-11T12:00:00+0800", paid: "no", amountPaid: "0.00", price: "65.00" });
  w.clock.now += 60_000;
  await seed(w.d);
  w.clock.now = perthAt("2027-01-10", "16:50");
  await reconcile(w.d);
  assert.equal(w.outbox.length, 0, "nothing before 5 pm");

  w.clock.now = perthAt("2027-01-10", "17:00");
  const r = await reconcile(w.d);
  assert.equal(r.tomorrow, 1);
  assert.equal(w.outbox.length, 1);
  const m = w.outbox[0];
  assert.equal(m.subject, "Sessions tomorrow, Monday 11 January: 3 sessions");
  assert.deepEqual(m.to, ["studio@example.com"]);
  assert.deepEqual(m.bcc, ["copy@example.com"]);
  const at = (s: string) => m.text.indexOf(s);
  assert.ok(at("Early Bird") > 0 && at("Early Bird") < at("Late Morning") && at("Late Morning") < at("Owes Money"), "in time order");
  assert.ok(!m.text.includes("Gone Away") && !m.text.includes("Next Week"), "not cancelled ones, not the day after");
  assert.match(m.text, /on Ray's calendar/);
  assert.match(m.text, /0412 345 678/);
  assert.match(m.text, /Not paid yet \(\$65\)/);
  assert.match(m.html, /href="tel:0412345678"/);

  w.clock.now = perthAt("2027-01-10", "17:10");
  await reconcile(w.d);
  w.clock.now = perthAt("2027-01-10", "20:00");
  w.book({ id: 105, firstName: "Evening", lastName: "Booker", datetime: "2027-01-11T15:00:00+0800" });
  await reconcile(w.d);
  assert.deepEqual(subjects(w).filter((s) => s.startsWith("Sessions tomorrow")).length, 1, "one list a day");
  assert.ok(subjects(w).some((s) => /^New booking: Evening Booker/.test(s)), "the late booking has its own email");

  w.clock.now = perthAt("2027-01-11", "17:00");
  await reconcile(w.d);
  assert.equal(subjects(w).at(-1), "Sessions tomorrow, Tuesday 12 January: 1 session", "the next day has its own list");
});

test("the studio's day-before list: nothing booked tomorrow sends nothing, even if a booking comes later that evening", async () => {
  const w = world({ studioTomorrow: true });
  w.clock.now = perthAt("2027-01-10", "09:00");
  await seed(w.d);
  w.clock.now = perthAt("2027-01-10", "17:00");
  await reconcile(w.d);
  w.clock.now = perthAt("2027-01-10", "19:00");
  w.book({ id: 110, firstName: "Only", lastName: "One", datetime: "2027-01-11T09:00:00+0800" });
  await reconcile(w.d);
  assert.deepEqual(subjects(w).map((s) => s.split(":")[0]), ["New booking"]);
});

test("the studio's day-before list: off unless switched on, and a failed send is retried", async () => {
  const off = world();
  off.clock.now = perthAt("2027-01-10", "09:00");
  off.book({ id: 120, datetime: "2027-01-11T09:00:00+0800" });
  off.clock.now += 60_000;
  await seed(off.d);
  off.clock.now = perthAt("2027-01-10", "17:00");
  await reconcile(off.d);
  assert.deepEqual(off.outbox, []);

  const w = world({ studioTomorrow: true });
  w.clock.now = perthAt("2027-01-10", "09:00");
  w.book({ id: 121, datetime: "2027-01-11T09:00:00+0800" });
  w.clock.now += 60_000;
  await seed(w.d);
  w.clock.now = perthAt("2027-01-10", "17:00");
  w.failSends.n = 2; // the first send and the same run's retry both fail
  await reconcile(w.d);
  assert.deepEqual(w.outbox, []);
  w.clock.now = perthAt("2027-01-10", "17:10");
  await reconcile(w.d);
  assert.deepEqual(subjects(w), ["Sessions tomorrow, Monday 11 January: 1 session"]);
});
