// StretchFLEX gift certificates: one Lambda behind CloudFront at /api/gift/*.
//
//   POST /api/gift/checkout  gift details → the gift (c, t) and the Acuity product to pay for, on the gift page
//   GET  /api/gift/order     ?c=&t=[&o=] → the gift, for the gift page and the thank-you page (completes it if paid)
//   GET  /api/gift/view      ?c=&t= → certificate fields for the mobile certificate
//   GET  /api/gift/pdf       ?c=&t= → printable PDF
//   POST /api/gift/booking-answers  the questions asked after a booking is paid (./answers.ts)
//   POST /api/gift/booking-gender   the gender answer, asked before the times, saved once the booking is made (./answers.ts)
//   POST /api/gift/booking-details  name, phone and email as they are typed, before payment (./unfinished.ts)
//   POST /api/gift/arrival   someone opened the site by a tagged link (?source=instagram), counted for the studio (./arrivals.ts)
//   /api/gift/unfinished and under it: the studio's page of unfinished bookings, behind a sign-in (./unfinished-page.ts)
//   GET  /api/gift/book-days, book-times, book-check, book-status and POST book-start: sessions booked and paid for on the site (./booking.ts)
//   POST /api/gift/acuity-hook, POST /api/gift/membership-visit, GET /api/gift/membership-paid,
//   /api/gift/member/*: memberships (./membership.ts)
//   POST /api/gift/membership-checkout, POST /api/gift/square-hook: memberships paid on Square (./member-square.ts)
//   GET  /api/gift/email/logo.png   the logo in the membership emails (the booking emails' own picture)
//
// Direct invokes: { action: "sweep" } (at midnight Perth time, and every 10
// minutes: completes paid gifts whose buyer closed the tab before returning,
// sends gifts whose delivery day has begun, and sends again any gift email or
// receipt that didn't go), { action: "deliver", code }
// (sends one paid gift now, by hand), { action: "complete", code, order }
// (completes a gift with the Acuity order that paid for it, by hand),
// { action: "unanswered" } (every minute: online stretch bookings with no gender
// answer, for the studio to check the therapist, ./unanswered.ts), { action: "check" }
// (setup check), { action: "members" } (every morning: memberships, ./membership.ts).
//
// Payment is Acuity's own checkout for the matching private product, shown in
// a frame on the gift page (the studio's choice, 14 December 2026: payment
// stays with Acuity, and nobody leaves the site). Acuity makes the code when it
// is paid. The gift is then matched to that order: by the order number the
// frame reports, or by the buyer's email. Its code goes on the certificate.
//
// When a gift is paid: the buyer gets a receipt with the certificate, and the
// recipient's email goes now or, for a later day, at 12 am (midnight) Perth
// time as that day begins. A gift is only marked "sent" once that email has
// gone: one that fails, or a run that is cut off, is picked up by the next
// sweep. (Gifts begun before the change were paid on Square, and their code is
// made in Acuity here; that path stays until they are done.)
import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { acuityProductFor, describe, validUntil, type GiftChoice } from "../../src/lib/gift/catalog";
import type { CertificateFields } from "../../src/lib/gift/certificate";
import { bookingQuestions, saveAnswers, saveGender } from "./answers";
import { myBookings } from "./my-bookings";
import { sweepUnanswered } from "./unanswered";
import { saveArrival } from "./arrivals";
import { saveDetails } from "./unfinished";
import { alertUnfinished } from "./unfinished-alert";
import { unfinishedRoute } from "./unfinished-page";
import { LOGO_PNG } from "../notify/logo";
import { acuityHook, alertJoins, checkMembers, memberRoute, paidFor, saveJoinVisit } from "./membership";
import { settleCheckouts, squareHook, startCheckout } from "./member-square";
import { bookCheck, bookDays, bookTimes, bookingStatus, sessionPrices, startBooking, sweepBookings } from "./booking";
import { buyerEmail, pdfUrl, recipientEmail, viewUrl } from "./emails";
import { certificatePdf, landscapePng } from "./render";
import {
  acuityCertificate, acuityCodes, acuityOrders, claimOrder, claimReceipt, claimSend, dueGifts, dueReceipts, getGift, looseOrder, orderClaimed, param, pendingGifts, putNewGift, redeemCode, redeemCodes, sendMail, underLimit,
  squareLocation, squareOrderPaid, updateGift, type AcuityCode, type AcuityOrder, type Gift,
} from "./services";

type HttpEvent = {
  rawPath?: string;
  rawQueryString?: string;
  body?: string;
  isBase64Encoded?: boolean;
  cookies?: string[];
  headers?: Record<string, string | undefined>;
  requestContext?: { domainName?: string; http?: { method: string; sourceIp?: string } };
  action?: string;
  code?: string;
  order?: number;
};

const SITE = () => process.env.SITE_ORIGIN ?? "https://stretchflex.au";
const json = (status: number, body: unknown) => ({
  statusCode: status,
  headers: { "content-type": "application/json", "cache-control": "no-store" },
  body: JSON.stringify(body),
});
// CloudFront shows the site's 404 page for 403/404, so "not found" answers use 422.
const notFound = (error: string) => json(422, { error });

export async function handler(event: HttpEvent, context: { invokedFunctionArn: string; getRemainingTimeInMillis?: () => number }) {
  process.env.SELF_ARN = context.invokedFunctionArn;
  try {
    if (event.action) return await direct(event, () => context.getRemainingTimeInMillis?.() ?? Infinity);
    const method = event.requestContext?.http?.method ?? "GET";
    const path = (event.rawPath ?? "").replace(/\/+$/, "");
    const query = new URLSearchParams(event.rawQueryString ?? "");
    const raw = event.body ? (event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body) : "";
    const route = `${method} ${path}`;
    const c = query.get("c") ?? "";
    const t = query.get("t") ?? "";
    if (route === "POST /api/gift/checkout") {
      if (!(await underLimit(visitorIp(event), 10))) return json(429, { error: "Too many attempts. Please try again in an hour, or call us on 0432 569 077." });
      return await checkout(raw);
    }
    if (route === "POST /api/gift/booking-answers") {
      if (!(await underLimit(visitorIp(event), 20, "answers"))) return json(429, { error: "Too many attempts. Please call us on 0432 569 077." });
      const r = await saveAnswers(raw);
      return json(r.status, r.body);
    }
    if (route === "POST /api/gift/booking-gender") {
      if (!(await underLimit(visitorIp(event), 20, "gender"))) return json(429, { error: "Too many attempts." });
      const r = await saveGender(raw);
      return json(r.status, r.body);
    }
    if (route === "POST /api/gift/booking-details") {
      if (!(await underLimit(visitorIp(event), 200, "details"))) return json(429, { error: "Too many attempts." });
      const r = await saveDetails(raw);
      return json(r.status, r.body);
    }
    if (route === "POST /api/gift/arrival") {
      if (!(await underLimit(visitorIp(event), 60, "arrival"))) return json(429, { error: "Too many attempts." });
      const r = await saveArrival(raw, event.headers?.["user-agent"] ?? "");
      return json(r.status, r.body);
    }
    if (path === "/api/gift/unfinished" || path.startsWith("/api/gift/unfinished/")) {
      // Trying passwords is counted on its own (Cognito also locks an account that is tried too often).
      const trying = method === "POST" && !path.endsWith("/contacted");
      if (!(await underLimit(visitorIp(event), trying ? 30 : 600, trying ? "signin" : "unfinished"))) return json(429, { error: "Too many attempts. Please try again in an hour." });
      return (await unfinishedRoute(method, path.slice("/api/gift/unfinished".length), { query, raw, cookies: (event.cookies ?? []).join("; ") })) ?? notFound("Not found");
    }
    if (route === "GET /api/gift/book-check") {
      if (!(await underLimit(visitorIp(event), 400, "times"))) return json(429, { error: "Too many attempts. Please call us on 0432 569 077." });
      const r = await bookCheck(query.get("s"), query.get("t"), query.get("c"));
      return json(r.status, r.body);
    }
    if (route === "GET /api/gift/book-days" || route === "GET /api/gift/book-times") {
      if (!(await underLimit(visitorIp(event), 400, "times"))) return json(429, { error: "Too many attempts. Please call us on 0432 569 077." });
      const r = route.endsWith("days") ? await bookDays(query.get("s"), query.get("m"), query.get("c")) : await bookTimes(query.get("s"), query.get("d"), query.get("c"));
      return json(r.status, r.body);
    }
    if (route === "GET /api/gift/booking-questions") {
      if (!(await underLimit(visitorIp(event), 60, "questions"))) return json(429, { error: "Too many attempts. Please call us on 0432 569 077." });
      const r = await bookingQuestions(query.get("r") ?? "", query.get("k") ?? "");
      return json(r.status, r.body);
    }
    if (route === "GET /api/gift/my-bookings") {
      const r = await myBookings(Object.fromEntries(query), visitorIp(event));
      return json(r.status, r.body);
    }
    if (route === "GET /api/gift/prices") {
      if (!(await underLimit(visitorIp(event), 400, "prices"))) return json(429, { error: "Too many attempts. Please call us on 0432 569 077." });
      const r = await sessionPrices();
      return json(r.status, r.body);
    }
    if (route === "POST /api/gift/book-start") {
      if (!(await underLimit(visitorIp(event), 12, "book"))) return json(429, { error: "Too many attempts. Please try again in an hour, or call us on 0432 569 077." });
      const r = await startBooking(raw);
      return json(r.status, r.body);
    }
    if (route === "GET /api/gift/book-status") {
      const r = await bookingStatus(query.get("b") ?? "", t);
      return json(r.status, r.body);
    }
    if (route === "GET /api/gift/order") {
      // The gift page asks every few seconds while Acuity's checkout is open.
      if (!(await underLimit(visitorIp(event), 1500, "order"))) return json(429, { error: "Too many attempts. Please call us on 0432 569 077." });
      return await order(c, t, query.get("o"));
    }
    if (route === "GET /api/gift/view") return await view(c, t);
    if (route === "GET /api/gift/pdf") return await pdf(c, t);
    if (route === "GET /api/gift/email/logo.png") {
      return { statusCode: 200, isBase64Encoded: true, headers: { "content-type": "image/png", "cache-control": "public, max-age=31536000, immutable" }, body: LOGO_PNG };
    }
    if (route === "POST /api/gift/acuity-hook") {
      const r = await acuityHook(raw, event.headers?.["x-acuity-signature"] ?? "");
      return json(r.status, r.body);
    }
    // The membership pages' own POSTs, sent from a page on another site: refused (see fromElsewhere).
    if (method === "POST" && (route === "POST /api/gift/membership-visit" || route === "POST /api/gift/membership-checkout" || path.startsWith("/api/gift/member/")) && fromElsewhere(event)) {
      console.warn("membership: a POST from a page on another site was refused", path);
      return json(403, { error: "Something went wrong. Please try again, or call us on 0432 569 077." });
    }
    if (route === "POST /api/gift/membership-visit") {
      if (!(await underLimit(visitorIp(event), 200, "join-visit"))) return json(429, { error: "Too many attempts." });
      const r = await saveJoinVisit(raw);
      return json(r.status, r.body);
    }
    if (route === "GET /api/gift/membership-paid") {
      // The Join page asks every few seconds while Acuity's checkout is open.
      if (!(await underLimit(visitorIp(event), 1500, "membership-paid"))) return json(429, { error: "Too many attempts. Please call us on 0432 569 077." });
      // With an order number, each ask can be a look-up in Acuity (for a number that is nobody's, every time): far
      // fewer of those. The Join page sends a number only once Acuity has confirmed an order, and then a few times.
      if (query.get("o") && !(await underLimit(visitorIp(event), 60, "membership-paid-order"))) return json(429, { error: "Too many attempts. Please call us on 0432 569 077." });
      const r = await paidFor(query.get("p") ?? "", query.get("o") ?? "", query.get("since") ?? "", query.get("v") ?? "", query.get("sq") === "1");
      return json(r.status, r.body);
    }
    if (route === "POST /api/gift/membership-checkout") {
      if (!(await underLimit(visitorIp(event), 20, "member-checkout"))) return json(429, { error: "Too many attempts. Please try again in an hour, or call us on 0432 569 077." });
      const r = await startCheckout(raw);
      return json(r.status, r.body);
    }
    if (route === "POST /api/gift/square-hook") {
      const r = await squareHook(raw, event.headers?.["x-square-hmacsha256-signature"] ?? "");
      return json(r.status, r.body);
    }
    if (path.startsWith("/api/gift/member/")) {
      const r = await memberRoute(method, path.slice("/api/gift/member".length), { raw, cookies: (event.cookies ?? []).join("; "), ip: visitorIp(event) });
      if (!r) return notFound("Not found");
      return { ...json(r.status, r.body), ...(r.cookies ? { cookies: r.cookies } : {}) };
    }
    return notFound("Not found");
  } catch (e) {
    console.error(e);
    return json(500, { error: "Something went wrong. Please try again, or call us on 0432 569 077." });
  }
}

/* ───────────────────────────── buying ───────────────────────────── */

/**
 * True for a POST that a page on another site made a visitor's browser send. A browser names the page's own site
 * in Origin on every POST a script or a form makes; the site's own pages name this site (the address they called,
 * or the site's own). No Origin at all: not a browser's page (Square's and Acuity's servers send none), so not this.
 * Without this, any website could have its visitors' browsers ask for sign-in codes or payment pages here, each
 * from the visitor's own address, so no limit per visitor would count them.
 */
export function fromElsewhere(event: HttpEvent): boolean {
  const origin = event.headers?.origin ?? "";
  if (!origin) return false;
  if (origin === SITE()) return false;
  // The browser's own word that the page is on the address it called (a page can't set it): the site opened at its
  // CloudFront address, which calls the API under another name. Only ever a reason to answer, never to refuse.
  if (event.headers?.["sec-fetch-site"] === "same-origin") return false;
  try {
    return new URL(origin).host !== (event.headers?.host ?? event.requestContext?.domainName ?? "");
  } catch {
    return true;
  }
}

/**
 * The visitor, for counting tries. API Gateway sees them itself on the live domain. A copy of the site
 * whose own address is a CloudFront one (the preview) is reached through CloudFront, which names the
 * visitor in CloudFront-Viewer-Address: only there is that header believed. The API's raw AWS address
 * answers as well, and on it the header is whatever the caller sent, so believing it let a caller give
 * a new "address" with every try and never reach a limit.
 */
export function visitorIp(event: HttpEvent): string {
  const behindCloudFront = /^https:\/\/[\w.-]+\.cloudfront\.net$/.test(SITE());
  const viaCloudFront = behindCloudFront && (event.requestContext?.domainName ?? "").endsWith(".amazonaws.com") && event.headers?.["cloudfront-viewer-address"];
  return viaCloudFront ? event.headers!["cloudfront-viewer-address"]!.replace(/:\d+$/, "") : event.requestContext?.http?.sourceIp ?? "";
}

const EMAIL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i;
const clean = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

// No 0/O, 1/I/L: easy to read out over the phone. No dashes: typed as-is into Acuity.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const newCode = () => "SFX" + Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
const CODE = /^SFX[A-Z0-9]{8}$/;

const perthDay = (offsetDays = 0) => new Date(Date.now() + offsetDays * 864e5).toLocaleDateString("en-CA", { timeZone: "Australia/Perth" });

async function checkout(raw: string) {
  let input: Record<string, unknown>;
  try {
    input = JSON.parse(raw);
  } catch {
    return json(400, { error: "Bad request" });
  }
  const choice: GiftChoice =
    input.kind === "experience" ? { kind: "experience", id: clean(input.id, 60) } : { kind: "value", amount: Number(input.amount) };
  const item = describe(choice);
  const recipientName = clean(input.recipientName, 60);
  const recipientEmail = clean(input.recipientEmail, 120).toLowerCase();
  const fromName = clean(input.fromName, 60);
  const fromEmail = clean(input.fromEmail, 120).toLowerCase();
  const message = clean(input.message, 80);
  let deliver = clean(input.deliver, 10) || "now";
  if (deliver !== "now") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(deliver) || deliver > perthDay(365)) return json(400, { error: "Choose a delivery date within the next 12 months." });
    if (deliver <= perthDay()) deliver = "now";
  }
  const errors: string[] = [];
  if (!item || !acuityProductFor(choice)) errors.push("Choose an experience or a gift value.");
  if (!recipientName) errors.push("Add the recipient’s name.");
  if (!EMAIL.test(recipientEmail)) errors.push("Check the recipient’s email address.");
  if (!fromName) errors.push("Add your name.");
  if (!EMAIL.test(fromEmail)) errors.push("Check your email address.");
  if (errors.length || !item) return json(400, { error: errors.join(" ") });

  // The newest code under the product now: the one Acuity makes for this buyer will be a later one.
  const product = acuityProductFor(choice)!;
  let certAfter: number;
  try {
    certAfter = (await acuityCodes(product)).reduce((top, code) => Math.max(top, Number(code.id) || 0), 0);
  } catch (e) {
    console.error("checkout", e);
    return json(502, { error: "We couldn’t start the payment. Please try again, or call us on 0432 569 077." });
  }

  // Going back to change the details and paying again starts a new gift. The one before is dropped,
  // and the new one looks for a payment from as far back as it did. (A gift for another product is
  // left as it is, so a payment already made for it can still be found.)
  const before = await mine(clean(input.c, 20), clean(input.t, 60), true);
  if (before?.status === "pending" && before.pay === "acuity" && before.product === product) {
    certAfter = Math.min(certAfter, before.certAfter ?? certAfter);
    await updateGift(before.code, { status: "void" }, "pending", "replaced by a new checkout");
  }

  const now = new Date();
  const gift: Gift = {
    code: newCode(),
    token: randomBytes(18).toString("base64url"),
    status: "pending",
    choice,
    title: item.title,
    detail: item.detail,
    price: item.price,
    recipientName,
    recipientEmail,
    fromName,
    fromEmail,
    message,
    deliver,
    validUntil: validUntil(now),
    createdAt: now.toISOString(),
    pay: "acuity",
    product,
    certAfter,
  };
  await putNewGift(gift);
  return json(200, { c: gift.code, t: gift.token, product });
}

const sameEmail = (a: string | undefined, b: string) => (a ?? "").trim().toLowerCase() === b.trim().toLowerCase();
const PAID = new Set(["paid", "delivered"]);
/**
 * An order with nothing to pay: a coupon covered all of it. Acuity completes it, makes its code and emails the
 * buyer, but leaves it "unpaid" for good, since no payment was ever taken. It is a finished order all the same.
 */
const isFree = (o: AcuityOrder | undefined) => o?.status === "unpaid" && Number(o.total) === 0;

/** Codes bought and paid for under this gift's product since its checkout began, oldest first, with the buyer's email. `free`: the order had nothing to pay. */
async function boughtSince(g: Gift): Promise<(AcuityCode & { orderID: number; buyer: string; free: boolean })[]> {
  if (!g.product || g.certAfter === undefined) return [];
  const codes = (await acuityCodes(g.product)).filter((c) => c.productID === g.product && c.id > g.certAfter! && Number(c.orderID) > 0 && !CODE.test(c.certificate));
  if (!codes.length) return [];
  const orders = new Map((await acuityOrders()).map((o) => [Number(o.id), o]));
  // An order Acuity lists must be paid; one it doesn't list (it shows the latest hundred) has its code, which is only made once paid.
  return codes
    .filter((c) => !orders.has(Number(c.orderID)) || PAID.has(orders.get(Number(c.orderID))!.status) || isFree(orders.get(Number(c.orderID))))
    .map((c) => ({ ...c, orderID: Number(c.orderID), buyer: orders.get(Number(c.orderID))?.email || c.email, free: isFree(orders.get(Number(c.orderID))) }))
    .sort((a, b) => a.id - b.id);
}

/**
 * The order Acuity took for this gift, once it is paid there: the one the gift
 * page was told about (`reported`), or one bought with the buyer's email. An
 * order belongs to one gift only. `codes` are all the codes Acuity made for it,
 * oldest first: one, or more if the buyer raised the quantity in Acuity's cart.
 */
async function paidInAcuity(g: Gift, reported?: number): Promise<{ orderID: number; codes: string[]; free: boolean } | null> {
  const bought = await boughtSince(g);
  const own = bought.filter((c) => c.orderID === reported);
  const byEmail = bought.filter((c) => c.orderID !== reported && sameEmail(c.buyer, g.fromEmail));
  for (const c of [...own, ...byEmail])
    if (await claimOrder(c.orderID, g.code)) return { orderID: c.orderID, codes: bought.filter((b) => b.orderID === c.orderID).map((b) => b.certificate), free: c.free };
  return null;
}

/** Checks whether the gift has been paid for and, if so, completes it. Safe to call any number of times. */
async function settle(g: Gift, reported?: number): Promise<Gift> {
  if (g.status !== "pending") return g;
  let paid: Gift;
  if (g.pay === "acuity") {
    const bought = await paidInAcuity(g, reported);
    if (!bought) return g;
    const many = bought.codes.length > 1;
    const now = {
      status: "paid" as const,
      paidAt: new Date().toISOString(),
      redeem: bought.codes[0],
      ...(many ? { redeemAll: bought.codes } : {}),
      acuityOrder: bought.orderID,
      acuity: true,
      ...(bought.free ? { free: true } : {}),
      receipt: "due" as const,
    };
    if (!(await updateGift(g.code, now, "pending", `${bought.free ? "completed in Acuity with a coupon, nothing to pay" : "paid in Acuity"}, order ${bought.orderID}${many ? `, ${bought.codes.length} codes` : ""}`))) return (await getGift(g.code)) ?? g;
    paid = { ...g, ...now };
  } else {
    // Begun before payment moved to Acuity: paid on Square, and the code is made in Acuity here.
    if (!g.squareOrder || !(await squareOrderPaid(g.squareOrder))) return g;
    if (!(await updateGift(g.code, { status: "paid", paidAt: new Date().toISOString(), receipt: "due" }, "pending", "paid in Square"))) return (await getGift(g.code)) ?? g;
    paid = { ...g, status: "paid", receipt: "due" };
    try {
      await acuityCertificate(acuityProductFor(g.choice)!, g.code, g.recipientEmail);
      await updateGift(g.code, { acuity: true }, undefined, "code created in Acuity");
    } catch (e) {
      console.error("acuity", g.code, e);
      await updateGift(g.code, { acuity: false }, undefined, `Acuity code not created: ${(e as Error).message}`);
    }
  }

  // The buyer's receipt first: it shouldn't depend on the recipient's address working.
  // (Either email that doesn't go now is sent by the next sweep.)
  await sendReceipt(paid);
  // Later days are sent by the midnight sweep as that day begins (Perth time).
  if (g.deliver === "now") await deliver(paid);
  return (await getGift(g.code)) ?? paid;
}

async function order(code: string, token: string, reported?: string | null) {
  const g = await mine(code, token, true);
  if (!g) return notFound("We couldn’t find your order.");
  // `reported`: Acuity's number for the order just paid, as its checkout told the gift page.
  const now = await settle(g, reported && /^\d{1,15}$/.test(reported) ? Number(reported) : undefined);
  const done = now.status !== "pending";
  return json(200, {
    paid: done,
    code: redeemCode(now),
    codes: redeemCodes(now),
    title: now.title,
    recipientName: now.recipientName,
    recipientEmail: now.recipientEmail,
    deliver: now.deliver,
    pdf: done ? pdfUrl(now) : null,
    view: done ? viewUrl(now) : null,
  });
}

function fields(g: Gift): CertificateFields {
  return { recipient: g.recipientName, from: g.fromName, title: g.title, detail: g.detail, message: g.message, code: redeemCode(g), validUntil: g.validUntil };
}

async function mailWithCertificate(g: Gift, to: string, mail: { subject: string; html: string; text: string }) {
  const [png, doc] = await Promise.all([landscapePng(fields(g), viewUrl(g)), certificatePdf(fields(g), viewUrl(g), redeemCodes(g))]);
  await sendMail({
    to,
    ...mail,
    replyTo: "info@stretchflex.au",
    files: [
      { name: "certificate.png", type: "image/png", data: png, inline: true },
      { name: `StretchFLEX-gift-${redeemCode(g)}.pdf`, type: "application/pdf", data: doc },
    ],
  });
}

const STUDIO = process.env.STUDIO_EMAIL || "info@stretchflex.au";

/** Emails the buyer their receipt: true once it has gone. One that fails is tried again by the sweep, six times in all. */
async function sendReceipt(g: Gift): Promise<boolean> {
  try {
    await mailWithCertificate(g, g.fromEmail, buyerEmail(g));
  } catch (e) {
    console.error("receipt", g.code, e);
    const fails = (g.receiptFails ?? 0) + 1;
    await updateGift(g.code, { receiptFails: fails, receiptUntil: 0, ...(fails >= 6 ? { receipt: "failed" as const } : {}) }, undefined, `receipt not sent: ${(e as Error).message}`);
    return false;
  }
  await updateGift(g.code, { receipt: "sent" }, undefined, `receipt emailed to ${g.fromEmail}`);
  return true;
}

/**
 * Emails the recipient: true once the email has gone. One run holds the gift
 * while it sends, and the gift only becomes "sent" afterwards. A send that
 * fails, or a run cut off part-way, leaves it "paid" for the next sweep. At
 * the third failure the studio is told, once; the sweeps keep trying.
 */
async function deliver(g: Gift): Promise<boolean> {
  if (!(await claimSend(g.code))) return false;
  try {
    await mailWithCertificate(g, g.recipientEmail, recipientEmail(g));
  } catch (e) {
    console.error("deliver", g.code, e);
    const why = (e as Error).message;
    const fails = (g.sendFails ?? 0) + 1;
    await updateGift(g.code, { sendFails: fails, sendingUntil: 0 }, undefined, fails <= 3 ? `email to ${g.recipientEmail} failed: ${why}` : undefined);
    if (fails === 3) {
      try {
        await tellStudioUnsent(g, why);
        await updateGift(g.code, {}, undefined, "the studio was told the email is not going");
      } catch (err) {
        console.error("deliver tell", g.code, err);
      }
    }
    return false;
  }
  await updateGift(g.code, { status: "sent", sentAt: new Date().toISOString() }, "paid", `emailed to ${g.recipientEmail}`);
  return true;
}

/** A paid gift the website can't email to its recipient: the studio is told, with the certificate, so it can be passed on by hand. */
async function tellStudioUnsent(g: Gift, why: string) {
  const text = `The website has tried three times to email a gift certificate to its recipient, and it has not gone.

Gift: ${g.title}, code ${redeemCodes(g).join(", ")}
From: ${g.fromName} (${g.fromEmail})
For: ${g.recipientName} (${g.recipientEmail})
Delivery: ${g.deliver === "now" ? "as soon as paid" : g.deliver}
What went wrong: ${why}

The gift is paid for and its code can be redeemed. The website keeps trying every 10 minutes.

If the recipient needs it sooner, you can send them the certificate yourself:
${pdfUrl(g)}

If this keeps happening, please pass this email to your web developer.`;
  await sendMail({ to: STUDIO, subject: `Gift certificate not emailed to ${g.recipientName}`, text, html: `<pre style="font:14px/1.5 sans-serif;white-space:pre-wrap">${text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre>` });
}

/* ───────────────────────────── receiving ───────────────────────────── */

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

async function mine(code: string, token: string, pendingOk = false) {
  if (!CODE.test(code) || !token) return null;
  const g = await getGift(code);
  if (!g || g.status === "void" || (!pendingOk && g.status === "pending")) return null;
  return same(g.token, token) ? g : null;
}

async function view(code: string, token: string) {
  const g = await mine(code, token);
  if (!g) return notFound("We couldn’t find that certificate.");
  return json(200, { ...fields(g), codes: redeemCodes(g), kind: g.choice.kind, pdf: pdfUrl(g) });
}

async function pdf(code: string, token: string) {
  const g = await mine(code, token);
  if (!g) return notFound("We couldn’t find that certificate.");
  const doc = await certificatePdf(fields(g), viewUrl(g), redeemCodes(g));
  return {
    statusCode: 200,
    isBase64Encoded: true,
    headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="StretchFLEX-gift-${redeemCode(g).replace(/[^\w-]/g, "")}.pdf"`, "cache-control": "private, max-age=3600" },
    body: doc.toString("base64"),
  };
}

/* ───────────────────────────── paid, but whose? ───────────────────────────── */

/**
 * A gift paid for in Acuity that no gift on the site could be matched to (the
 * buyer used another email there, and closed the page before it heard back):
 * after 20 minutes the studio is told, once, with the gifts it may belong to.
 * Acuity has already emailed the buyer its code.
 */
async function tellStudio(waiting: Gift[]) {
  const seen = new Set<number>();
  for (const g of waiting) {
    for (const code of await boughtSince(g)) {
      if (seen.has(code.orderID)) continue;
      seen.add(code.orderID);
      if ((await orderClaimed(code.orderID)) || (await looseOrder(code.orderID, 20)) !== "tell") continue;
      const maybe = waiting.filter((w) => w.product === code.productID && (w.certAfter ?? Infinity) < code.id);
      const text = `A gift certificate was paid for in Acuity, but the website could not tell which gift it belongs to, so the website's certificate has not been sent to the recipient.

Acuity order ${code.orderID}: ${g.title}, code ${code.certificate}, bought with ${code.buyer}. Acuity has emailed that address the code, and it can be redeemed.

Gifts started on the website that it may belong to:
${maybe.map((w) => `- ${w.code}: from ${w.fromName} (${w.fromEmail}) for ${w.recipientName} (${w.recipientEmail}), ${w.deliver === "now" ? "send now" : `send on ${w.deliver}`}${w.message ? `, message "${w.message}"` : ""}`).join("\n")}

To send the website's certificate, your web developer can complete the right gift with this order number.`;
      await sendMail({ to: STUDIO, subject: `Gift paid in Acuity, not matched on the website: order ${code.orderID}`, text, html: `<pre style="font:14px/1.5 sans-serif;white-space:pre-wrap">${text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre>` });
    }
  }
}

/* ───────────────────────────── direct invokes ───────────────────────────── */

/** One email with its certificate takes up to 20 seconds to make and send: a sweep stops sending when less than this is left of its run. */
const SEND_ROOM_MS = 45_000;

async function direct(event: HttpEvent, timeLeft: () => number) {
  if (event.action === "members") return await checkMembers();
  if (event.action === "deliver" && event.code) {
    const g = await getGift(event.code);
    if (g?.status === "paid") await deliver(g);
    return { ok: true };
  }
  if (event.action === "complete" && event.code && event.order) {
    // By hand: a gift the site couldn't match to its Acuity order (see tellStudio).
    const g = await getGift(event.code);
    return g ? { status: (await settle(g, Number(event.order))).status } : { ok: false };
  }
  if (event.action === "sweep") {
    // Newest first: if one buyer began twice, the order goes to the gift they began last.
    const pending = (await pendingGifts()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    let done = 0;
    const waiting: Gift[] = [];
    for (const g of pending) {
      try {
        if ((await settle(g)).status !== "pending") done++;
        else if (g.pay === "acuity") waiting.push(g);
      } catch (e) {
        console.error("sweep", g.code, e);
      }
    }
    try {
      await tellStudio(waiting);
    } catch (e) {
      console.error("sweep loose", e);
    }
    // Gifts for a later day: sent at midnight Perth time as the day begins (the
    // 10-minute runs catch any the midnight run missed, and retry failed sends).
    let sent = 0;
    const due = await dueGifts(perthDay());
    for (const g of due) {
      // Out of time: the rest stay "paid" and go with the next run, 10 minutes on.
      if (timeLeft() < SEND_ROOM_MS) {
        console.warn("sweep: out of time,", due.length - due.indexOf(g), "gifts left for the next run");
        break;
      }
      try {
        if (await deliver(g)) sent++;
      } catch (e) {
        console.error("sweep deliver", g.code, e);
      }
    }
    // Receipts that didn't go when the gift was paid.
    let receipts = 0;
    for (const g of await dueReceipts().catch((e) => (console.error("sweep receipts", e), [] as Gift[]))) {
      if (timeLeft() < SEND_ROOM_MS) break;
      try {
        if ((await claimReceipt(g.code)) && (await sendReceipt(g))) receipts++;
      } catch (e) {
        console.error("sweep receipt", g.code, e);
      }
    }
    // Sessions booked on the site: book the paid ones, release the times nobody paid for.
    let bookings: unknown = null;
    try {
      bookings = await sweepBookings();
    } catch (e) {
      console.error("sweep bookings", e);
    }
    // People who typed their details on the membership Join page and left without paying: the studio is emailed once each.
    let joins: unknown = null;
    try {
      joins = await alertJoins();
    } catch (e) {
      console.error("sweep joins", e);
    }
    // The same for people who left a booking unfinished: everyone who newly shows under "To contact" (./unfinished-alert.ts).
    let left: unknown = null;
    try {
      left = await alertUnfinished();
    } catch (e) {
      console.error("sweep unfinished", e);
    }
    // Memberships paid for on Square whose buyer never came back to the Join page (nothing is asked of Square unless that is on).
    let paidOnSquare: unknown = null;
    try {
      paidOnSquare = await settleCheckouts();
    } catch (e) {
      console.error("sweep square", e);
    }
    return { pending: pending.length, completed: done, delivered: sent, receipts, bookings, joins, left, paidOnSquare };
  }
  if (event.action === "unanswered") return await sweepUnanswered();
  if (event.action === "check") {
    // Setup check: which connections work (no secrets returned).
    const out: Record<string, string> = {};
    try {
      out.square = `ok, location ${await squareLocation()}`;
    } catch (e) {
      out.square = (e as Error).message;
    }
    try {
      const user = await param(process.env.ACUITY_USER_PARAM ?? "");
      const key = await param(process.env.ACUITY_KEY_PARAM ?? "");
      const r = await fetch("https://acuityscheduling.com/api/v1/me", { headers: { Authorization: "Basic " + Buffer.from(`${user}:${key}`).toString("base64") } });
      const me = (await r.json().catch(() => ({}))) as Record<string, any>;
      out.acuity = r.ok ? `ok, ${me.name ?? me.email ?? "account"}` : `Acuity ${r.status}`;
    } catch (e) {
      out.acuity = (e as Error).message;
    }
    return out;
  }
  return { ok: false };
}
