// Memberships, after Acuity's checkout on /membership/join has taken the first payment.
//
//   POST /api/gift/acuity-hook          Acuity's webhooks: a paid order (a new member) and a booking
//                                       made or moved (a membership code used by someone else)
//   GET  /api/gift/membership-paid      ?p=<plan>&o=<order> or &since=<ms>: has the Join page's
//                                       membership been paid? (paid or not, and nothing else)
//   POST /api/gift/member/code          { email } → a 6-digit sign-in code, emailed to a member, or to
//                                       anyone Acuity has a booking for (the page shows them their bookings)
//   POST /api/gift/member/verify        { email, code } → signed in for 30 days (cookie)
//   GET  /api/gift/member/me            the signed-in client's memberships (if any) and bookings, live from Acuity
//   POST /api/gift/member/cancel        { id } → asks the studio to cancel, after the minimum term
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
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { MEMBER_PAGE, PLANS, factsOf, type Plan } from "../../src/content/memberships";
import { BOOKABLE } from "../../src/content/site";
import { letter, type Letter } from "./member-emails";
import * as Store from "./member-store";
import type { Member } from "./member-store";
import { acuity, param, sendMail, underLimit } from "./services";

/** The studio's inbox (STUDIO_EMAIL: Basecase's on a test copy of the site, as ./answers.ts). */
const STUDIO = process.env.STUDIO_EMAIL || "info@stretchflex.au";
const SITE = () => process.env.SITE_ORIGIN ?? "https://stretchflex.au";
const PERTH = "Australia/Perth";
const DAY = 86_400_000;
const WEEK = 7 * DAY;
const SESSION_DAYS = 30;
const CODE_MINUTES = 10;
const CODE_TRIES = 5;
export const MEMBER_COOKIE = "sf_member";
const COOKIE_PATH = "/api/gift/member";

type Result = { status: number; body: Record<string, unknown>; cookies?: string[] };
const ok = (body: Record<string, unknown> = {}): Result => ({ status: 200, body: { ok: true, ...body } });
const bad = (status: number, error: string): Result => ({ status, body: { error } });

const EMAIL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i;
const text = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const lower = (v: unknown) => text(v, 120).toLowerCase();
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
const seconds = () => Math.floor(Date.now() / 1000);
const nameOf = (m: { firstName?: string; lastName?: string }) => `${m.firstName ?? ""} ${m.lastName ?? ""}`.trim();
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
const dayStart = (day: string) => Date.parse(`${day}T00:00:00+08:00`);

/** The plan a membership row or order product belongs to. */
const planFor = (product: unknown): Plan | undefined => PLANS.find((p) => p.product === Number(product));
const planOf = (m: Member) => PLANS.find((p) => p.slug === m.plan) ?? planFor(m.product);

/**
 * The day the last payment the minimum term asks for is taken: from then on a member may ask to
 * cancel. Counted from the payments made and the week paid for (each payment is taken as the
 * week before it ends), so a membership that stopped and began again isn't let out early by the
 * calendar. For one that never stopped this is joined + (weeks - 1) weeks.
 */
const cancelFrom = (m: Member) => {
  const paidUntil = acuityTime(m.expiration);
  if (m.weeksPaid < m.weeks && Number.isFinite(paidUntil)) return perthDay(paidUntil + (m.weeks - m.weeksPaid - 1) * WEEK);
  return perthDay(Date.parse(m.joinedAt) + (m.weeks - 1) * WEEK);
};
/** Whether the minimum term has been paid: every weekly payment it asks for taken (or due today). */
export const termDone = (m: Member, now = Date.now()) => m.weeksPaid >= m.weeks || perthDay(now) >= cancelFrom(m);
/** Weekly payments still owed under the minimum term, and what they come to. */
const owed = (m: Member) => {
  const left = Math.max(0, m.weeks - m.weeksPaid);
  return { left, amount: left * (planOf(m)?.weekly ?? 0) };
};
const money = (n: number) => `$${n.toLocaleString("en-AU", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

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

const memberRows = (m: Member): [string, string][] => {
  const plan = planOf(m);
  return [
    ["Member", nameOf(m) || "No name given"],
    ["Email", m.email || "Not given"],
    ["Phone", m.phone || "Not given"],
    ["Membership", plan ? `${plan.name}, ${plan.price} a week` : `Product ${m.product}`],
    ["Joined", longDay(Date.parse(m.joinedAt))],
    ["Minimum term", plan ? `${plan.term}: ${m.weeks} weekly payments` : `${m.weeks} weekly payments`],
    ["Can cancel from", longDay(dayStart(cancelFrom(m)))],
    ["Code", m.code],
  ];
};

async function tellStudio(subject: string, body: Omit<Letter, "for">, replyTo?: string) {
  const { html, text: plain } = letter({ ...body, for: "studio" });
  await sendMail({ to: studioTo(), bcc: copyTo(), subject, html, text: plain, replyTo: replyTo && EMAIL.test(replyTo) ? replyTo : undefined });
}

/** An email to a member. `copy: false` for a sign-in code, which goes to nobody but them. */
async function tellMember(to: string, subject: string, body: Omit<Letter, "for">, copy = true) {
  const { html, text: plain } = letter({ ...body, for: "member" });
  await sendMail({ to, bcc: copy ? copyTo() : [], subject, html, text: plain, replyTo: STUDIO });
}

/**
 * The member's welcome, the moment they've joined: their code (this email is how they get it),
 * what they pay and when, and how the membership works, in the site's own words.
 */
async function welcome(m: Member, plan: Plan, paid: string) {
  const until = acuityTime(m.expiration);
  const each = plan.sessions.map((x) => `${x.each} × ${BOOKABLE.find((b) => b.id === x.id)?.name ?? x.id}`).join(", ");
  const book = BOOKABLE.find((b) => b.id === plan.sessions[0]?.id)?.bookHref ?? "/book-your-session";
  await tellMember(m.email, `Welcome to StretchFLEX ${plan.name}: your membership code`, {
    title: m.firstName ? `Welcome to ${plan.name}, ${m.firstName}.` : `Welcome to ${plan.name}.`,
    big: { label: "Your membership code", value: m.code },
    line: "This code is yours only. Please don’t share it with anyone.",
    intro: `Your ${plan.name} membership has started. Enter your code at the payment step each time you book, and your session is covered by your membership.`,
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
    console.error("acuity hook: signature didn't match; ignored");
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

/** The memberships an order bought (nearly always one; Acuity's cart lets someone add another). */
const plansIn = (o: Pick<AcuityOrder, "products">) => [...new Set((o.products ?? []).map((p) => planFor(p.id)).filter((p): p is Plan => Boolean(p)))];
/** The membership an order bought, if it bought one. */
const membershipIn = (o: Pick<AcuityOrder, "products">) => plansIn(o)[0];

/**
 * A paid order: if it bought a membership, the member is saved with their code, the member is
 * emailed their welcome (with the code) and the studio is told. Each once per order. `from`: the webhook, the Join page asking, or the morning check, which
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

  for (const c of codes) {
    const plan = plans.find((p) => p.product === Number(c.productID))!;
    const m: Member = {
      id: `m#${c.id}`,
      kind: "member",
      code: String(c.certificate).trim().toUpperCase(),
      certId: Number(c.id),
      orderId: id,
      product: plan.product,
      plan: plan.slug,
      firstName: text(o.firstName, 60),
      lastName: text(o.lastName, 60),
      email: lower(o.email),
      phone: text(o.phone, 30),
      joinedAt: new Date(joined).toISOString(),
      minimumEnd: perthDay(joined + plan.weeks * WEEK),
      weeks: plan.weeks,
      weeksPaid: 1,
      expiration: text(c.expiration, 30),
      status: "active",
      updatedAt: new Date(now).toISOString(),
    };
    const made = await Store.putNew({ ...m, told: quiet, welcomed: quiet });
    await Store.putRow({ id: `c#${m.code}`, kind: "code", member: m.id });
    const kept = made ? { ...m, told: quiet, welcomed: quiet } : await Store.getRow<Member & { told?: boolean; welcomed?: boolean }>(m.id);
    // The welcome carries their code, so it goes first; if it fails, the webhook is tried again.
    const hasEmail = EMAIL.test(m.email);
    // What the order came to, when it bought this membership alone ($0 with a full coupon).
    const total = Number(o.total);
    const paid = codes.length === 1 && o.total != null && o.total !== "" && Number.isFinite(total) ? money(total) : "";
    if (kept && !kept.welcomed) {
      if (hasEmail) await welcome(m, plan, paid);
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
          rows: memberRows(m),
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

type AcuityBooking = { id: number; firstName?: string; lastName?: string; email?: string; certificate?: string | null; type?: string; datetime?: string; canceled?: boolean };

/** A booking made or moved with a membership code: the studio is told once if the person isn't the member (memberships aren't shared). */
export async function checkBooking(id: number): Promise<{ note: string }> {
  const a = (await acuity(`appointments/${id}`)) as AcuityBooking;
  const code = text(a.certificate, 40).toUpperCase();
  if (!code) return { note: "no code" };
  const pointer = await Store.getRow(`c#${code}`);
  if (!pointer) return { note: "not a membership code" };
  const m = await Store.getRow<Member>(String(pointer.member));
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
        ["Code", m.code],
      ],
      after: ["If it’s the member booking under another name or email, nothing needs doing. If not, you can cancel the booking in Acuity."],
    },
    m.email,
  );
  return { note: "told the studio" };
}

/* ───────────────────────────── the morning check ───────────────────────────── */

/**
 * Every morning. First the orders a webhook missed. Then each membership's code in Acuity:
 * its expiry moves on a week with each weekly payment. One whose expiry has passed (by a day:
 * Acuity takes the next payment as the week ends) without moving, or that is gone, has stopped:
 * a payment failed, or it was cancelled in Acuity.
 */
export async function checkMembers(now = Date.now()) {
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

  const members = (await Store.allMembers()).filter((m) => m.status !== "cancelled");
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
        .filter((c) => lower(c.email) === m.email && Number(c.productID) === m.product && acuityTime(c.expiration) > acuityTime(m.expiration))
        .sort((a, b) => acuityTime(b.expiration) - acuityTime(a.expiration))[0];
      const c = own && !(newer && acuityTime(newer.expiration) > acuityTime(own.expiration)) ? own : newer ?? own;
      const fields: Record<string, unknown> = { checkedAt: new Date(now).toISOString() };
      const was = acuityTime(m.expiration), is = c ? acuityTime(c.expiration) : NaN;
      if (c && Number.isFinite(is) && (!Number.isFinite(was) || is > was + DAY)) {
        // One week a payment; a membership that had stopped and began again paid one, however long the gap.
        const weeks = !Number.isFinite(was) ? 0 : m.status === "stopped" ? 1 : Math.max(1, Math.round((is - was) / WEEK));
        fields.weeksPaid = m.weeksPaid + weeks;
        fields.expiration = text(c.expiration, 30);
        if (weeks) found.renewed++;
        // They asked to cancel, and Acuity has charged another week: it wasn't cancelled there.
        if (weeks && m.status === "cancel-requested") {
          found.reminded++;
          await studioStillToCancel({ ...m, weeksPaid: m.weeksPaid + weeks }, is);
        }
      }
      // The email on the member's code in Acuity is the one that counts (the studio may correct it there).
      const theirs = lower(c?.email);
      if (c && EMAIL.test(theirs) && theirs !== m.email) fields.email = theirs;
      if (c && Number(c.id) !== m.certId) {
        fields.certId = Number(c.id);
        fields.code = String(c.certificate).trim().toUpperCase();
        await Store.putRow({ id: `c#${fields.code}`, kind: "code", member: m.id });
      }
      const live = Boolean(c) && Number.isFinite(is) && is + DAY > now;
      const counted = { ...m, weeksPaid: Number(fields.weeksPaid ?? m.weeksPaid) } as Member;

      if (live && m.status === "stopped") {
        // Started again in Acuity (the studio reactivated it, or the member updated their card).
        fields.status = "active";
        fields.stoppedAt = "";
        found.back++;
      } else if (!live && m.status === "cancel-requested") {
        fields.status = "cancelled";
        fields.stoppedAt = new Date(now).toISOString();
        found.ended++;
        await memberEnded(counted);
      } else if (!live && m.status === "active") {
        fields.status = "stopped";
        fields.stoppedAt = new Date(now).toISOString();
        found.stopped++;
        await studioStopped(counted, c ? acuityTime(c.expiration) : NaN);
      }
      fields.updatedAt = new Date(now).toISOString();
      await Store.updateRow(m.id, fields);
    } catch (e) {
      found.errors++;
      console.error("members: member", m.id, e);
    }
  }
  console.log("members", JSON.stringify(found));
  return found;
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

async function memberEnded(m: Member) {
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

let recentCheck = 0;
/**
 * Has this visit's membership been paid? With the order number Acuity's confirmation reported
 * (the usual way): that order, saved by the webhook or looked up now. Without it (the message
 * didn't come): a member of this plan who joined since the page began, if there's exactly one.
 */
export async function paidFor(planSlug: string, order: string, since: string): Promise<Result> {
  const plan = PLANS.find((p) => p.slug === planSlug);
  if (!plan) return bad(400, "no such membership");
  if (/^\d{1,12}$/.test(order)) {
    const r = await handleOrder(Number(order), "page").catch((e) => (console.error("paid?", order, e), { note: "error", plans: [] as string[] }));
    return ok({ paid: (r.plans ?? []).includes(plan.slug) });
  }
  const from = Number(since);
  if (!Number.isFinite(from) || from < Date.now() - 2 * 3_600_000) return ok({ paid: false });
  // An order the webhook hasn't brought yet: looked for at most every 20 seconds, whoever asks.
  if (Date.now() - recentCheck > 20_000) {
    recentCheck = Date.now();
    try {
      for (const o of ((await acuity("orders?max=10")) as AcuityOrder[]) ?? []) {
        if (membershipIn(o)?.slug === plan.slug && o.status === "paid" && !(await Store.getRow(`o#${o.id}`))) await handleOrder(o.id, "page").catch(() => {});
      }
    } catch {}
  }
  const joined = (await Store.allMembers()).filter((m) => m.plan === plan.slug && Date.parse(m.joinedAt) >= from - 60_000);
  return ok({ paid: joined.length === 1 });
}

/* ───────────────────────────── the member page ───────────────────────────── */

const cookieOf = (cookies: string) => cookies.split(/;\s*/).find((c) => c.startsWith(`${MEMBER_COOKIE}=`))?.slice(MEMBER_COOKIE.length + 1) ?? "";
const sessionCookie = (value: string, age: number) => `${MEMBER_COOKIE}=${value}; Path=${COOKIE_PATH}; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;

async function signedIn(cookies: string): Promise<string | null> {
  const key = cookieOf(cookies);
  if (!/^[\w-]{43}$/.test(key)) return null;
  const row = await Store.getRow(`s#${hash(key)}`);
  return row && Number(row.expires) > seconds() ? String(row.email) : null;
}

const readJson = (raw: string): Record<string, unknown> => {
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
    const tries = await Store.addTry(`login#${email}`);
    if (tries > CODE_TRIES) {
      await Store.deleteRow(`login#${email}`);
      return bad(400, "Too many wrong codes. Ask for a new one.");
    }
    const want = Buffer.from(String(row.hash)), got = Buffer.from(hash(`${email}:${code}`));
    if (want.length !== got.length || !timingSafeEqual(want, got)) return bad(400, "That code isn’t right. Check the email and try again.");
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
    if (!termDone(m)) {
      return bad(400, `Your minimum term isn’t finished yet. You can ask to cancel from ${longDay(dayStart(cancelFrom(m)))}.`);
    }
    const at = new Date().toISOString();
    const plan = planOf(m);
    const ends = acuityTime(m.expiration);
    const endsText = Number.isFinite(ends) ? longDay(ends) : "the end of their current week";
    await tellStudio(
      `Cancel membership: ${plan?.name ?? "membership"}, ${nameOf(m) || m.email}`,
      {
        title: "A member asked to cancel",
        intro: `${nameOf(m) || "A member"} asked to cancel their ${plan?.name ?? ""} membership from their member page. This is their written notice. Their minimum term is complete.`,
        rows: [...memberRows(m), ["Weekly payments made", String(m.weeksPaid)], ["Asked", longDay(Date.parse(at))], ["Ends", endsText]],
        after: [
          `Please cancel the subscription in Acuity before ${endsText}, so they aren’t charged again: Clients, then the client, then Subscriptions, then Cancel. They can use their sessions until then.`,
          "We’ll email them when Acuity shows the membership has ended.",
        ],
      },
      m.email,
    );
    // Saved only once the studio has been told: if that email fails, nothing is recorded and the member's next try sends it.
    await Store.updateRow(m.id, { status: "cancel-requested", cancelRequestedAt: at, updatedAt: at });
    await tellMember(m.email, `Your StretchFLEX ${plan?.name ?? ""} cancellation`.replace(/\s+/g, " "), {
      title: "We’ve got your cancellation",
      intro: `Hi ${m.firstName || "there"}, we’ve received your request to cancel your ${plan?.name ?? "StretchFLEX"} membership.`,
      rows: [["Membership", plan ? `${plan.name}, ${plan.price} a week` : "Membership"], ["Ends", endsText]],
      after: [
        "Your membership ends at the end of your current week, and you won’t be charged after that. You can still use any sessions left this week.",
        "Changed your mind, or have a question? Call us on 0432 569 077 or email info@stretchflex.au.",
      ],
    }).catch((e) => console.error("cancel email", e));
    return ok(await memberView(email));
  }

  return null;
}

/** Online changes close this long before a session (the studio's policy, as ./my-bookings.ts). */
const CHANGE_CLOSES_MS = 24 * 3_600_000;
type AcuityAppointment = { id: number; datetime: string; email?: string; type?: string; calendar?: string; canceled?: boolean; certificate?: string | null; appointmentTypeID?: number; confirmationPage?: string; firstName?: string; canClientCancel?: boolean; canClientReschedule?: boolean };
/** Acuity's email filter is exact (checked 23 December 2026), but an empty one returns everyone: only rows that carry this email are ever used. */
const theirOwn = (email: string) => (a: { email?: string }) => Boolean(email) && lower(a.email) === email;

/** Whether Acuity has a booking for this email, in the last year or to come: then they can sign in to see it. */
async function hasBookings(email: string, now = Date.now()) {
  try {
    const list = await acuity(`appointments?email=${encodeURIComponent(email)}&minDate=${perthDay(now - 365 * DAY)}&max=1&excludeForms=true`);
    return Array.isArray(list) && list.some(theirOwn(email));
  } catch (e) {
    console.error("member code: Acuity", e);
    return false;
  }
}

/** What the member page shows: each membership (newest first), live from Acuity, and their bookings. */
export async function memberView(email: string, now = Date.now()) {
  const mine = (await Store.allMembers()).filter((m) => m.email === email).sort((a, b) => b.joinedAt.localeCompare(a.joinedAt));
  const [codes, appts] = await Promise.all([
    acuity(`certificates?email=${encodeURIComponent(email)}`).then((r) => (Array.isArray(r) ? (r as AcuityCode[]).filter(theirOwn(email)) : [])).catch(() => null),
    acuity(`appointments?email=${encodeURIComponent(email)}&minDate=${perthDay(now - 60 * DAY)}&max=100&excludeForms=true`)
      .then((r) => (Array.isArray(r) ? (r as AcuityAppointment[]).filter(theirOwn(email)) : []))
      .catch(() => null),
  ]);
  // A member's name as they joined; anyone else's as Acuity has it on their bookings.
  const first = mine.find((m) => m.firstName)?.firstName ?? text(appts?.find((a) => a.firstName)?.firstName, 60);
  return {
    email,
    firstName: first,
    acuityDown: codes === null || appts === null,
    memberships: mine.map((m) => {
      const plan = planOf(m);
      const live = codes?.find((c) => Number(c.id) === m.certId) ?? codes?.find((c) => String(c.certificate).toUpperCase() === m.code);
      const until = acuityTime(live?.expiration ?? m.expiration);
      const done = termDone(m, now);
      return {
        id: m.id,
        plan: m.plan,
        name: plan?.name ?? "Membership",
        collection: plan?.collection ?? "",
        price: plan?.price ?? "",
        status: m.status,
        code: m.code,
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
        sessions: (plan?.sessions ?? []).map((s) => {
          const session = BOOKABLE.find((b) => b.id === s.id);
          const left = session?.acuityId && live?.remainingCounts ? live.remainingCounts[String(session.acuityId)] : undefined;
          return { id: s.id, name: session?.name ?? s.id, each: s.each, left: typeof left === "number" ? left : null, href: session?.bookHref ?? "/book-your-session" };
        }),
      };
    }),
    bookings: (appts ?? [])
      .filter((a) => !a.canceled)
      .map((a) => {
        const at = Date.parse(a.datetime);
        return {
          id: a.id,
          when: Number.isFinite(at) ? new Date(at).toLocaleString("en-AU", { timeZone: PERTH, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "",
          at,
          session: text(a.type, 80),
          with: text(a.calendar, 60),
          withCode: Boolean(a.certificate && mine.some((m) => m.code === String(a.certificate).toUpperCase())),
          past: at < now,
          /** Acuity's own page for the booking, to reschedule or cancel it (as in the booking emails). */
          manage: at - now > CHANGE_CLOSES_MS && (a.canClientCancel !== false || a.canClientReschedule !== false) && /^https:\/\/[a-z0-9.-]*acuityscheduling\.com\//.test(String(a.confirmationPage ?? "")) ? String(a.confirmationPage) : "",
        };
      })
      .sort((a, b) => (a.past === b.past ? (a.past ? b.at - a.at : a.at - b.at) : a.past ? 1 : -1))
      .slice(0, 20),
  };
}

/* ───────────────────────────── the studio's list ───────────────────────────── */

/** The members for the studio's page (./members-view.ts), newest first. */
export async function studioMembers(now = Date.now()) {
  return (await Store.allMembers())
    .sort((a, b) => b.joinedAt.localeCompare(a.joinedAt))
    .map((m) => {
      const plan = planOf(m);
      return { ...m, planName: plan?.name ?? m.plan, price: plan?.price ?? "", weekly: plan?.weekly ?? 0, cancelFrom: cancelFrom(m), termDone: termDone(m, now), owed: owed(m) };
    });
}
export type StudioMember = Awaited<ReturnType<typeof studioMembers>>[number];

/** A member's sessions, for the studio: what's left this week, and their bookings to come and last been. */
export type MemberSessions = {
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
      const withCode = (a: AcuityAppointment) => String(a.certificate ?? "").trim().toUpperCase() === m.code;
      const theirs = (appts as AcuityAppointment[]).filter((a) => !a.canceled && Number.isFinite(at(a)) && (withCode(a) || theirOwn(m.email)(a)));
      const past = theirs.filter((a) => at(a) < now).sort((a, b) => at(b) - at(a))[0];
      found.set(m.id, {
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
 * The steps of joining, numbered as src/lib/join-visit.ts. Like the booking page
 * (./unfinished-report.ts), nobody's name is known before they pay: Acuity asks it.
 * `leg` is the place each takes in the dashboard's "Where people leave" (its CSS).
 */
export const JOIN_STEPS = [
  { step: 1, name: "Membership and terms", where: "Your website", leg: "s1" },
  { step: 2, name: "Add to cart", where: "Acuity", leg: "s3" },
  { step: 3, name: "Details and payment", where: "Acuity", leg: "s4" },
] as const;
const VISIT = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const VISIT_DAYS = 365;
/** Someone this recent may still be joining. */
const QUIET_MINUTES = 30;

/**
 * POST /api/gift/membership-visit, from the Join page:
 *   { id, plan, step, device }  how far a visit got (only ever forward)
 *   { id, joined }               it was paid for: Acuity's order id, or "page"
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
  const step = Number(input.step);
  if (!plan || !JOIN_STEPS.some((s) => s.step === step)) return bad(400, "Bad request");
  await Store.stepJoin(`j#${id}`, { plan: plan.slug, step, device: input.device === "phone" ? "phone" : "computer", updatedAt: now, expires: seconds() + VISIT_DAYS * 86_400 });
  return ok();
}

/** The numbers for the Members page: visits, where they stopped, by membership, by device and over time (shaped as the bookings report). */
export async function joinReport(days: number, now = Date.now()) {
  const since = now - days * DAY;
  const visits = (await Store.allJoins()).filter(
    (r) => Number(r.expires) * 1000 > now && Date.parse(r.updatedAt) >= since && (r.joined || now - Date.parse(r.updatedAt) >= QUIET_MINUTES * 60_000),
  );
  const joined = visits.filter((r) => r.joined).length;
  const reached = JOIN_STEPS.map(({ step }) => visits.filter((r) => r.joined || r.step >= step).length);
  const left = reached.map((n, i) => n - (reached[i + 1] ?? joined));
  const group = (of: (r: Store.JoinVisit) => string) =>
    [...new Set(visits.map(of))]
      .filter(Boolean)
      .map((name) => {
        const mine = visits.filter((r) => of(r) === name);
        return { name, visits: mine.length, booked: mine.filter((r) => r.joined).length };
      })
      .sort((a, b) => b.visits - a.visits);
  const span = days > 30 ? 7 : 1;
  const columns = Array.from({ length: Math.ceil(days / span) }, (_, i) => ({ from: now - (i + 1) * span * DAY, to: now - i * span * DAY, visits: 0, booked: 0 })).reverse();
  for (const r of visits) {
    const column = columns[columns.length - 1 - Math.floor((now - Date.parse(r.updatedAt)) / (span * DAY))];
    if (column) (column.visits++, r.joined && column.booked++);
  }
  return {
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
