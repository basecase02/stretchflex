// Square (payment), Acuity (redeemable codes), AWS SES (email) and the gift
// table. Keys live in SSM Parameter Store under /raymancini/<env>/stretchflex/*
// and are read once per cold start.
import { SSMClient, GetParameterCommand } from "@aws-sdk/client-ssm";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand, ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import { randomBytes } from "node:crypto";

const env = (name: string) => process.env[name] ?? "";
const ssm = new SSMClient({});
const cache = new Map<string, Promise<string>>();

/** A key from SSM. Found values are kept; a missing one is asked for again next time (so a key saved later works at once). */
export function param(name: string): Promise<string> {
  if (!cache.has(name)) {
    const value = ssm
      .send(new GetParameterCommand({ Name: name, WithDecryption: true }))
      .then((r) => r.Parameter?.Value ?? "")
      .catch(() => "");
    cache.set(name, value);
    value.then((v) => {
      if (!v) cache.delete(name);
    });
  }
  return cache.get(name)!;
}

/* ─────────────────────────────── Square ─────────────────────────────── */

const SQUARE = "https://connect.squareup.com/v2";

export async function square(path: string, body?: unknown, method?: "DELETE") {
  const token = await param(env("SQUARE_TOKEN_PARAM"));
  if (!token) throw new Error("Square token missing");
  const res = await fetch(`${SQUARE}/${path}`, {
    method: method ?? (body ? "POST" : "GET"),
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "Square-Version": "2025-01-23" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (!res.ok) throw new Error(`Square ${res.status}: ${json.errors?.[0]?.detail ?? "error"}`);
  return json;
}

let locationId: Promise<string> | null = null;
/** The StretchFLEX location in Square (the one Acuity uses too). */
export function squareLocation(): Promise<string> {
  return (locationId ??= square("locations").then((r) => {
    const all = (r.locations ?? []).filter((l: any) => l.status === "ACTIVE");
    const named = all.find((l: any) => /stretchflex/i.test(l.name ?? ""));
    const loc = named ?? all[0];
    if (!loc) throw new Error("No active Square location");
    return loc.id as string;
  }));
}

/** True once the order behind a payment link has been paid in full. */
export async function squareOrderPaid(orderId: string): Promise<boolean> {
  const { order } = await square(`orders/${orderId}`);
  if (!order) return false;
  const due = order.net_amount_due_money?.amount;
  return (order.tenders?.length ?? 0) > 0 && (due === undefined || due === 0) && order.state !== "CANCELED";
}

/* ─────────────────────────────── Acuity ─────────────────────────────── */

/** A call to Acuity's API (https://developers.acuityscheduling.com). */
export async function acuity(path: string, init?: { method: string; body: unknown }) {
  const user = await param(env("ACUITY_USER_PARAM"));
  const key = await param(env("ACUITY_KEY_PARAM"));
  if (!user || !key) throw new Error("Acuity API key missing");
  const res = await fetch(`https://acuityscheduling.com/api/v1/${path}`, {
    method: init?.method ?? "GET",
    headers: { Authorization: "Basic " + Buffer.from(`${user}:${key}`).toString("base64"), "Content-Type": "application/json" },
    body: init ? JSON.stringify(init.body) : undefined,
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (!res.ok) throw Object.assign(new Error(`Acuity ${res.status}: ${json.message ?? json.error ?? "error"}`), { status: res.status });
  return json;
}

/** Issues a code in Acuity under a gift product, so it can be redeemed when booking online. */
export async function acuityCertificate(productID: number, code: string, email: string) {
  return acuity("certificates", { method: "POST", body: { productID, certificate: code, email } });
}

/** A gift code in Acuity. `orderID` is the order it was bought with (null for one made by the studio or through the API). */
export type AcuityCode = { id: number; certificate: string; productID: number; orderID: number | null; email: string };

/** One answer from Acuity serves every caller for 5 seconds, so a sweep over many gifts asks once per product. */
const recent = new Map<string, { at: number; list: Promise<unknown[]> }>();
function listed<T>(path: string): Promise<T[]> {
  const kept = recent.get(path);
  if (kept && Date.now() - kept.at < 5000) return kept.list as Promise<T[]>;
  const list = acuity(path).then((r) => (Array.isArray(r) ? (r as unknown[]) : []));
  recent.set(path, { at: Date.now(), list });
  list.catch(() => recent.delete(path));
  return list as Promise<T[]>;
}

/** Every code under a gift product. */
export const acuityCodes = (productID: number) => listed<AcuityCode>(`certificates?productID=${productID}`);

/** An order in Acuity's own checkout (packages and gifts): `status` is "paid", "unpaid" or "delivered"; `total` is what there was to pay. */
export type AcuityOrder = { id: number; status: string; email: string; total?: number | string };

/** The latest orders, newest or oldest first (Acuity doesn't say which, so they are looked up by id). */
export const acuityOrders = () => listed<AcuityOrder>("orders?max=100");

/* ─────────────────────────────── Email (SES) ─────────────────────────────── */

export type Attachment = { name: string; type: string; data: Buffer; inline?: boolean };
const ses = new SESv2Client({});

const b64 = (b: Buffer) => b.toString("base64").replace(/.{76}/g, "$&\r\n");
const header = (t: string) => (/^[\x20-\x7e]*$/.test(t) ? t : `=?UTF-8?B?${Buffer.from(t).toString("base64")}?=`);

/**
 * Sends HTML + text with attachments (inline ones by Content-ID = file name). `to` may be several
 * inboxes; `bcc` is a hidden copy, named to Amazon only and never written in the email itself.
 */
export async function sendMail(m: { to: string | string[]; bcc?: string[]; subject: string; html: string; text: string; replyTo?: string; files?: Attachment[] }) {
  const to = Array.isArray(m.to) ? m.to : [m.to];
  const mixed = "mix_" + randomBytes(8).toString("hex");
  const related = "rel_" + randomBytes(8).toString("hex");
  const alt = "alt_" + randomBytes(8).toString("hex");
  const inline = (m.files ?? []).filter((f) => f.inline);
  const attached = (m.files ?? []).filter((f) => !f.inline);
  const part = (f: Attachment, disposition: string) =>
    [
      `Content-Type: ${f.type}; name="${f.name}"`,
      "Content-Transfer-Encoding: base64",
      `Content-Disposition: ${disposition}; filename="${f.name}"`,
      ...(f.inline ? [`Content-ID: <${f.name}>`] : []),
      "",
      b64(f.data),
    ].join("\r\n");
  const raw = [
    `From: ${env("MAIL_FROM")}`,
    `To: ${to.join(", ")}`,
    ...(m.replyTo ? [`Reply-To: ${m.replyTo}`] : []),
    `Subject: ${header(m.subject)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${mixed}"`,
    "",
    `--${mixed}`,
    `Content-Type: multipart/related; boundary="${related}"`,
    "",
    `--${related}`,
    `Content-Type: multipart/alternative; boundary="${alt}"`,
    "",
    `--${alt}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    b64(Buffer.from(m.text)),
    `--${alt}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    b64(Buffer.from(m.html)),
    `--${alt}--`,
    ...inline.flatMap((f) => [`--${related}`, part(f, "inline")]),
    `--${related}--`,
    ...attached.flatMap((f) => [`--${mixed}`, part(f, "attachment")]),
    `--${mixed}--`,
    "",
  ].join("\r\n");
  await ses.send(new SendEmailCommand({ Content: { Raw: { Data: Buffer.from(raw) } }, ...(m.bcc?.length ? { Destination: { ToAddresses: to, BccAddresses: m.bcc } } : {}) }));
}

/* ─────────────────────────────── Gift table ─────────────────────────────── */

export type Gift = {
  code: string;
  token: string;
  status: "pending" | "paid" | "sent" | "void";
  choice: { kind: "experience"; id: string } | { kind: "value"; amount: number };
  title: string;
  detail: string;
  price: number;
  recipientName: string;
  recipientEmail: string;
  fromName: string;
  fromEmail: string;
  message: string;
  /** "now" or a Perth date, YYYY-MM-DD. */
  deliver: string;
  validUntil: string;
  createdAt: string;
  paidAt?: string;
  sentAt?: string;
  squareOrder?: string;
  squareLink?: string;
  /** Paid in Acuity's own checkout, shown on the gift page (from 14 December 2026). Gifts before that were paid on Square. */
  pay?: "acuity";
  /** The Acuity product being bought, and the newest code under it when the checkout began: the buyer's code is a later one. */
  product?: number;
  certAfter?: number;
  /** Acuity's order for this gift, and the code Acuity made for it: the one to redeem, shown on the certificate. */
  acuityOrder?: number;
  redeem?: string;
  /** Every code of that order, when the buyer raised the quantity in Acuity's cart (it allows up to 99): the gift carries them all. */
  redeemAll?: string[];
  /** True when there was nothing to pay: a coupon covered the whole order in Acuity. */
  free?: boolean;
  /** True once the code exists in Acuity (redeemable online). */
  acuity?: boolean;
  /** While a run is emailing the recipient: when its hold on the gift ends (ms). The gift stays "paid" until the email has gone. */
  sendingUntil?: number;
  /** How many times emailing the recipient has failed (the studio is told at the third). */
  sendFails?: number;
  /** The buyer's receipt: "due" from the moment the gift is paid until it has gone; "failed" after six tries. (Gifts paid before 15 December 2026 have none.) */
  receipt?: "due" | "sent" | "failed";
  receiptUntil?: number;
  receiptFails?: number;
  log?: { at: string; what: string }[];
};

/** The code to redeem: Acuity's own for a gift paid there, ours for an earlier one. */
export const redeemCode = (g: Gift) => g.redeem || g.code;

/** Every code the gift carries: one, or as many as were bought in Acuity's cart. */
export const redeemCodes = (g: Gift) => (g.redeemAll?.length ? g.redeemAll : [redeemCode(g)]);

/** What was paid: the price of one, times the number bought (nothing, when a coupon covered the order). */
export const paidTotal = (g: Gift) => (g.free ? 0 : g.price * redeemCodes(g).length);

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
const TABLE = () => env("GIFT_TABLE");

/* ─────────────────────────────── Rate limit ─────────────────────────────── */

/** True while this visitor is under `limit` tries of one kind (gift checkouts by default) this hour, counted in the shared rate table. Fails open. */
export async function underLimit(ip: string, limit: number, kind = "gift"): Promise<boolean> {
  if (!ip || !env("RATE_TABLE")) return true;
  const hour = Math.floor(Date.now() / 3_600_000);
  try {
    const r = await db.send(
      new UpdateCommand({
        TableName: env("RATE_TABLE"),
        Key: { pk: `${kind}#${ip}#${hour}` },
        UpdateExpression: "ADD #n :one SET #e = if_not_exists(#e, :exp)",
        ExpressionAttributeNames: { "#n": "count", "#e": "expires" },
        ExpressionAttributeValues: { ":one": 1, ":exp": (hour + 2) * 3600 },
        ReturnValues: "UPDATED_NEW",
      }),
    );
    return Number(r.Attributes?.count ?? 0) <= limit;
  } catch (e) {
    console.error("rate limit", e);
    return true;
  }
}

/**
 * One at a time: true if this caller now holds the named lock (for `seconds` at
 * most), false if someone else does. Kept in the rate table, which this
 * function may only update.
 */
export async function takeLock(name: string, seconds: number): Promise<boolean> {
  const now = Math.floor(Date.now() / 1000);
  try {
    await db.send(
      new UpdateCommand({
        TableName: env("RATE_TABLE"),
        Key: { pk: `lock#${name}` },
        UpdateExpression: "SET #e = :until",
        ConditionExpression: "attribute_not_exists(pk) OR #e < :now",
        ExpressionAttributeNames: { "#e": "expires" },
        ExpressionAttributeValues: { ":until": now + seconds, ":now": now },
      }),
    );
    return true;
  } catch (e) {
    if ((e as Error).name === "ConditionalCheckFailedException") return false;
    throw e;
  }
}

export async function dropLock(name: string) {
  await db
    .send(
      new UpdateCommand({
        TableName: env("RATE_TABLE"),
        Key: { pk: `lock#${name}` },
        UpdateExpression: "SET #e = :zero",
        ExpressionAttributeNames: { "#e": "expires" },
        ExpressionAttributeValues: { ":zero": 0 },
      }),
    )
    .catch((e) => console.error("lock", e));
}

/* ─────────────────────────────── Unfinished bookings ─────────────────────────────── */

/** Saves details typed on the booking page (./unfinished.ts). With `n`, only if nothing later has been saved already. */
export async function saveUnfinished(id: string, fields: Record<string, unknown>, n?: number) {
  const all = Object.entries(n === undefined ? fields : { ...fields, n });
  try {
    await db.send(
      new UpdateCommand({
        TableName: env("UNFINISHED_TABLE"),
        Key: { id },
        UpdateExpression: "SET " + all.map((_, i) => `#f${i} = :v${i}`).join(", "),
        ExpressionAttributeNames: Object.fromEntries([...all.map(([k], i) => [`#f${i}`, k]), ...(n === undefined ? [] : [["#n", "n"]])]),
        ExpressionAttributeValues: Object.fromEntries(all.map(([, v], i) => [`:v${i}`, v])),
        ...(n === undefined ? {} : { ConditionExpression: `attribute_not_exists(#n) OR #n < :v${all.length - 1}` }),
      }),
    );
  } catch (e) {
    if ((e as Error).name !== "ConditionalCheckFailedException") throw e;
  }
}

export type Unfinished = {
  id: string; firstName?: string; lastName?: string; phone?: string; email?: string; time?: string; device?: string;
  /**
   * The session's id in BOOKABLE, and how far the visit got (VISIT_STEP, src/lib/booking-visit.ts).
   * `v` 2: numbered from the session list (from 24 December 2026); without it, from "time" (stepNumber).
   */
  session?: string; step?: number; v?: number;
  /** The tag of the link they came in by (?source=instagram&campaign=…, src/lib/source.ts). */
  source?: string; campaign?: string;
  booked?: string; contacted?: string; updatedAt: string; expires: number;
  /** When the studio was emailed about them (./unfinished-alert.ts). */
  alerted?: string;
};

/** Marks a visit as emailed about, once: true only for the run that marks it. `at` "": taken off again (the email didn't go). */
export async function alertedUnfinished(id: string, at: string): Promise<boolean> {
  try {
    await db.send(
      new UpdateCommand({
        TableName: env("UNFINISHED_TABLE"), Key: { id }, UpdateExpression: "SET #a = :a",
        ConditionExpression: at ? "attribute_exists(#n) AND (attribute_not_exists(#a) OR #a = :none)" : "attribute_exists(#n)",
        ExpressionAttributeNames: { "#a": "alerted", "#n": "n" }, ExpressionAttributeValues: at ? { ":a": at, ":none": "" } : { ":a": at },
      }),
    );
    return true;
  } catch (e) {
    if ((e as Error).name === "ConditionalCheckFailedException") return false;
    throw e;
  }
}

/** Every row of typed details (not the sign-in rows, which have no `n`). */
export async function allUnfinished(): Promise<Unfinished[]> {
  const out: Unfinished[] = [];
  let start: Record<string, any> | undefined;
  do {
    const r = await db.send(
      new ScanCommand({ TableName: env("UNFINISHED_TABLE"), FilterExpression: "attribute_exists(#n)", ExpressionAttributeNames: { "#n": "n" }, ExclusiveStartKey: start }),
    );
    out.push(...((r.Items as Unfinished[]) ?? []));
    start = r.LastEvaluatedKey;
  } while (start);
  return out;
}

/**
 * Who made each Acuity booking the studio's page has looked up ("client", "studio" or "website"),
 * by appointment id. Acuity's list of bookings leaves it out, so each is looked up once and kept
 * in rows made#<id> (./unfinished-page.ts).
 */
export async function madeKnown(): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  let start: Record<string, any> | undefined;
  do {
    const r = await db.send(
      new ScanCommand({
        TableName: env("UNFINISHED_TABLE"),
        FilterExpression: "begins_with(#id, :made)",
        ExpressionAttributeNames: { "#id": "id" },
        ExpressionAttributeValues: { ":made": "made#" },
        ExclusiveStartKey: start,
      }),
    );
    for (const i of r.Items ?? []) out.set(String(i.id).slice(5), String(i.by ?? ""));
    start = r.LastEvaluatedKey;
  } while (start);
  return out;
}

/** Arrivals by tagged links, a row a day per tag (./arrivals.ts). */
/** `at:<page>`: how many of them opened that page (from 28 December 2026). */
export type Arrival = { day: string; source: string; campaign: string; count: number; phone?: number; computer?: number; [page: `at:${string}`]: number };

/** One more arrival by a tagged link on this Perth day. */
export async function countArrival(a: { day: string; source: string; campaign: string; page: string; device: "phone" | "computer"; expires: number }) {
  await db.send(
    new UpdateCommand({
      TableName: env("UNFINISHED_TABLE"),
      Key: { id: `arrive#${a.day}#${a.source}#${a.campaign}` },
      UpdateExpression: "ADD #c :one, #d :one, #p :one SET #day = :day, #s = :s, #k = :k, #e = if_not_exists(#e, :e)",
      ExpressionAttributeNames: { "#c": "count", "#d": a.device, "#p": `at:${a.page}`, "#day": "day", "#s": "source", "#k": "campaign", "#e": "expires" },
      ExpressionAttributeValues: { ":one": 1, ":day": a.day, ":s": a.source, ":k": a.campaign, ":e": a.expires },
    }),
  );
}

/** Every day's arrivals by tagged links that the table still keeps. */
export async function allArrivals(): Promise<Arrival[]> {
  const out: Arrival[] = [];
  let start: Record<string, any> | undefined;
  do {
    const r = await db.send(
      new ScanCommand({
        TableName: env("UNFINISHED_TABLE"),
        FilterExpression: "begins_with(#id, :a)",
        ExpressionAttributeNames: { "#id": "id" },
        ExpressionAttributeValues: { ":a": "arrive#" },
        ExclusiveStartKey: start,
      }),
    );
    out.push(...((r.Items as Arrival[]) ?? []));
    start = r.LastEvaluatedKey;
  } while (start);
  return out;
}

export async function getUnfinished(id: string) {
  return (await db.send(new GetCommand({ TableName: env("UNFINISHED_TABLE"), Key: { id }, ConsistentRead: true }))).Item;
}

/* ─────────────────────────────── Bookings ───────────────────────────────
   Sessions booked and paid for on the site (./booking.ts). They share the gift
   table; their codes start with BK and their statuses are their own, so the
   gift sweeps never pick them up. */

export type Booking = {
  code: string;
  token: string;
  /** held: time kept, waiting for payment. placing: paid, being put into Acuity. booked: done. expired: never paid, time released. stuck: paid, but Acuity wouldn't take it (the studio is emailed). */
  status: "held" | "placing" | "booked" | "expired" | "stuck";
  session: string;
  typeId: number;
  name: string;
  price: number;
  /** Acuity's own form, e.g. 2026-12-15T09:00:00+0800. */
  time: string;
  calendarId: number;
  blockId?: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  createdAt: string;
  paidAt?: string;
  squareOrder?: string;
  squareLink?: string;
  /** Square's checkout page for this booking. */
  squareUrl?: string;
  appointment?: number;
  /** Acuity's page for this booking: change, cancel, add to calendar. */
  manage?: string;
  /** True if Acuity shows it as paid (with a one-use code); otherwise it is marked paid in the booking's notes. */
  paidInAcuity?: boolean;
  log?: { at: string; what: string }[];
};

export const getBooking = (code: string) => getGift(code) as unknown as Promise<Booking | null>;
export const putNewBooking = (b: Booking) => putNewGift(b as unknown as Gift);
export const updateBooking = (code: string, fields: Partial<Booking>, from?: Booking["status"], note?: string) =>
  updateGift(code, fields as unknown as Partial<Gift>, from as unknown as Gift["status"], note);

/** Bookings from the last two days that still need something: unpaid holds, and paid ones not yet in Acuity. */
export async function openBookings(): Promise<Booking[]> {
  const since = new Date(Date.now() - 2 * 864e5).toISOString();
  const out: Booking[] = [];
  let start: Record<string, any> | undefined;
  do {
    const r = await db.send(
      new ScanCommand({
        TableName: TABLE(),
        FilterExpression: "(#s = :held OR #s = :placing) AND createdAt > :since",
        ExpressionAttributeNames: { "#s": "status" },
        ExpressionAttributeValues: { ":held": "held", ":placing": "placing", ":since": since },
        ExclusiveStartKey: start,
      }),
    );
    out.push(...((r.Items as Booking[]) ?? []));
    start = r.LastEvaluatedKey;
  } while (start);
  return out;
}

export async function getGift(code: string): Promise<Gift | null> {
  const r = await db.send(new GetCommand({ TableName: TABLE(), Key: { code } }));
  return (r.Item as Gift) ?? null;
}

export async function putNewGift(g: Gift) {
  await db.send(new PutCommand({ TableName: TABLE(), Item: g, ConditionExpression: "attribute_not_exists(code)" }));
}

/**
 * One gift per Acuity order: true if this gift has the order (now, or from an
 * earlier try), false if another gift does. The claim is a row of its own in
 * the gift table, which no sweep picks up.
 */
export async function claimOrder(order: number, gift: string): Promise<boolean> {
  const code = `ORD${order}`;
  try {
    await db.send(new PutCommand({ TableName: TABLE(), Item: { code, status: "claimed", gift, createdAt: new Date().toISOString() }, ConditionExpression: "attribute_not_exists(code)" }));
    return true;
  } catch (e) {
    if ((e as Error).name !== "ConditionalCheckFailedException") throw e;
    const r = await db.send(new GetCommand({ TableName: TABLE(), Key: { code } }));
    return r.Item?.gift === gift;
  }
}

export async function orderClaimed(order: number): Promise<boolean> {
  const r = await db.send(new GetCommand({ TableName: TABLE(), Key: { code: `ORD${order}` } }));
  return Boolean(r.Item);
}

/**
 * For a paid Acuity order no gift has claimed: "new" the first time it is seen,
 * "tell" once, when it has gone unclaimed for `minutes`, and "known" otherwise.
 */
export async function looseOrder(order: number, minutes: number): Promise<"new" | "tell" | "known"> {
  const code = `LOOSE${order}`;
  const r = await db.send(new GetCommand({ TableName: TABLE(), Key: { code } }));
  if (!r.Item) {
    await db.send(new PutCommand({ TableName: TABLE(), Item: { code, status: "seen", createdAt: new Date().toISOString() } }));
    return "new";
  }
  if (r.Item.status !== "seen" || Date.now() - Date.parse(r.Item.createdAt) < minutes * 60_000) return "known";
  return (await updateGift(code, { status: "told" } as unknown as Partial<Gift>, "seen" as unknown as Gift["status"])) ? "tell" : "known";
}

/** Gifts still waiting for payment, created in the last two days. */
export async function pendingGifts(): Promise<Gift[]> {
  const since = new Date(Date.now() - 2 * 864e5).toISOString();
  const out: Gift[] = [];
  let start: Record<string, any> | undefined;
  do {
    const r = await db.send(
      new ScanCommand({
        TableName: TABLE(),
        FilterExpression: "#s = :p AND createdAt > :since",
        ExpressionAttributeNames: { "#s": "status" },
        ExpressionAttributeValues: { ":p": "pending", ":since": since },
        ExclusiveStartKey: start,
      }),
    );
    out.push(...((r.Items as Gift[]) ?? []));
    start = r.LastEvaluatedKey;
  } while (start);
  return out;
}

/** Sets fields, optionally only if the status is `from` (returns false if it wasn't). */
export async function updateGift(code: string, fields: Partial<Gift>, from?: Gift["status"], note?: string): Promise<boolean> {
  const names: Record<string, string> = {};
  const values: Record<string, unknown> = {};
  const sets = Object.entries(fields).map(([k, v], i) => {
    names[`#f${i}`] = k;
    values[`:v${i}`] = v;
    return `#f${i} = :v${i}`;
  });
  if (note) {
    names["#log"] = "log";
    values[":note"] = [{ at: new Date().toISOString(), what: note }];
    values[":empty"] = [];
    sets.push("#log = list_append(if_not_exists(#log, :empty), :note)");
  }
  if (from) {
    names["#status"] = "status";
    values[":from"] = from;
  }
  try {
    await db.send(
      new UpdateCommand({
        TableName: TABLE(),
        Key: { code },
        UpdateExpression: "SET " + sets.join(", "),
        ConditionExpression: from ? "#status = :from" : "attribute_exists(code)",
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
      }),
    );
    return true;
  } catch (e) {
    if ((e as Error).name === "ConditionalCheckFailedException") return false;
    throw e;
  }
}

/**
 * Takes a gift for one email, for seven minutes: false if `condition` doesn't
 * hold, or another run is on it. Longer than the function's own time limit, so
 * two runs never send the same email; a run that is cut off part-way just lets
 * its hold run out, and the next sweep sends it.
 */
async function hold(code: string, field: "sendingUntil" | "receiptUntil", condition: string, names: Record<string, string>, values: Record<string, unknown>): Promise<boolean> {
  const now = Date.now();
  try {
    await db.send(
      new UpdateCommand({
        TableName: TABLE(),
        Key: { code },
        UpdateExpression: "SET #hold = :until",
        ConditionExpression: `${condition} AND (attribute_not_exists(#hold) OR #hold < :now)`,
        ExpressionAttributeNames: { "#hold": field, ...names },
        ExpressionAttributeValues: { ":now": now, ":until": now + 7 * 60_000, ...values },
      }),
    );
    return true;
  } catch (e) {
    if ((e as Error).name === "ConditionalCheckFailedException") return false;
    throw e;
  }
}

/** Takes a paid gift for emailing to its recipient. It stays "paid" until that email has gone. */
export const claimSend = (code: string) => hold(code, "sendingUntil", "#s = :paid", { "#s": "status" }, { ":paid": "paid" });

/** Takes a gift whose buyer's receipt is still due. */
export const claimReceipt = (code: string) => hold(code, "receiptUntil", "#r = :due", { "#r": "receipt" }, { ":due": "due" });

/** Gifts whose buyer's receipt hasn't gone, ten minutes after they were paid (the run that took the payment sends it first). */
export async function dueReceipts(): Promise<Gift[]> {
  const before = new Date(Date.now() - 10 * 60_000).toISOString();
  const out: Gift[] = [];
  let start: Record<string, any> | undefined;
  do {
    const r = await db.send(
      new ScanCommand({
        TableName: TABLE(),
        FilterExpression: "#r = :due AND paidAt < :before",
        ExpressionAttributeNames: { "#r": "receipt" },
        ExpressionAttributeValues: { ":due": "due", ":before": before },
        ExclusiveStartKey: start,
      }),
    );
    out.push(...((r.Items as Gift[]) ?? []));
    start = r.LastEvaluatedKey;
  } while (start);
  return out;
}

/** Paid gifts not yet emailed to the recipient: "now" ones (a failed send is retried) and later days that have arrived (`today` is the Perth date, YYYY-MM-DD). */
export async function dueGifts(today: string): Promise<Gift[]> {
  const out: Gift[] = [];
  let start: Record<string, any> | undefined;
  do {
    const r = await db.send(
      new ScanCommand({
        TableName: TABLE(),
        FilterExpression: "#s = :paid AND (#d = :now OR #d <= :today)",
        ExpressionAttributeNames: { "#s": "status", "#d": "deliver" },
        ExpressionAttributeValues: { ":paid": "paid", ":now": "now", ":today": today },
        ExclusiveStartKey: start,
      }),
    );
    out.push(...((r.Items as Gift[]) ?? []));
    start = r.LastEvaluatedKey;
  } while (start);
  return out;
}
