// POST /api/gift/booking-details: a visit to the booking page
// (src/lib/booking-visit.ts): the session and time, how far it got, and the
// name, phone and email, saved as they are typed, so the studio still has them
// if the client never pays. Acuity itself keeps
// nothing until a booking is paid.
//
//   { id, n, v, session, time, step, device, firstName, lastName, phone, email, source?, campaign? } → saved, the latest `n` wins
//   { id, booked: "<Acuity appointment id>" }                   → this one was finished
//
// `id` is a random number the page makes up for each visitor's booking. Nothing
// is read back here: the studio sees the list on its own page, behind a sign-in
// (./unfinished-page.ts). Rows delete themselves after a year.
// Health and gender answers are never saved here (privacy policy, sections 2 and 5).
// `source` and `campaign`: the tag of the link they came in by (src/lib/source.ts); once a visit has one it keeps it.
import { BOOKABLE } from "../../src/content/site";
import { tidyTag } from "../../src/lib/source-tag";
import { saveUnfinished } from "./services";

type Result = { status: number; body: Record<string, unknown> };
const bad: Result = { status: 400, body: { error: "Bad request" } };
const KEEP_DAYS = 365;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const clean = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

export async function saveDetails(raw: string): Promise<Result> {
  let input: Record<string, unknown>;
  try {
    input = JSON.parse(raw) ?? {};
  } catch {
    return bad;
  }
  const id = String(input.id ?? "");
  if (!ID.test(id)) return bad;
  const now = new Date();
  const expires = Math.floor(now.getTime() / 1000) + KEEP_DAYS * 86_400;

  if (input.booked !== undefined) {
    const booked = String(input.booked);
    if (!/^\d{1,12}$/.test(booked)) return bad;
    await saveUnfinished(id, { booked, updatedAt: now.toISOString(), expires });
    return { status: 200, body: { ok: true } };
  }

  const n = Number(input.n);
  // From 24 December 2026 the page sends `v: 2`, numbering from the session list (VISIT_STEP).
  // A page opened before then (still open in a tab) numbers from "time": moved up two to match.
  const v2 = Number(input.v) === 2;
  const step = Number(input.step) + (v2 ? 0 : 2);
  if (!Number.isSafeInteger(n) || n < 1 || !(v2 ? [1, 2, 3, 4, 5, 6] : [3, 4, 5, 6]).includes(step)) return bad;
  const source = tidyTag(input.source);
  const fields = {
    ...(source ? { source, campaign: tidyTag(input.campaign) } : {}),
    firstName: clean(input.firstName, 60),
    lastName: clean(input.lastName, 60),
    phone: clean(input.phone, 60),
    email: clean(input.email, 120),
    session: BOOKABLE.some((s) => s.id === input.session) ? String(input.session) : "",
    step,
    v: 2,
    device: input.device === "phone" ? "phone" : "computer",
    time: clean(input.time, 30),
    updatedAt: now.toISOString(),
    expires,
  };
  await saveUnfinished(id, fields, n);
  return { status: 200, body: { ok: true } };
}
