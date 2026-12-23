// GET /api/gift/my-bookings?r=<booking number>&e=<email>    (typed on the page)
// GET /api/gift/my-bookings?r=<booking number>&k=<token>    (the link in the emails)
//
// A client's bookings, for the bookings page (src/components/my-bookings.tsx):
// the one asked about, and every upcoming booking under the same email. The
// booking number is the reference shown after payment and in the emails; with
// it, the client proves who they are by the email the booking was made with,
// or by the token in their email's link (api/booking-token.ts).
//
// Only what the page shows is sent back: the session, its time and length,
// whether it is cancelled, and Acuity's own page to change or cancel it. Never
// the therapist, the price, the answers or anyone else's details. Each visitor
// may look 20 times an hour; a wrong reference and a wrong email get the same
// answer, so neither can be guessed one at a time.
import { tokenMatches } from "../booking-token";
import { acuity, param, underLimit } from "./services";

const ID = /^\d{1,12}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = "0432 569 077";
/** Online changes close this long before a session (the studio's policy). */
const CHANGE_CLOSES_MS = 24 * 3_600_000;

type Result = { status: number; body: unknown };

export type BookingRow = {
  id: string;
  session: string;
  /** As Acuity writes it, e.g. 2027-01-05T14:30:00+0800 (Perth time). */
  time: string;
  minutes: number;
  canceled: boolean;
  /** Acuity's page for the booking (change, cancel, add to calendar), while it can still be changed online. */
  change?: string;
};

const when = (t: string) => new Date(String(t).replace(/([+-]\d{2})(\d{2})$/, "$1:$2")).getTime();
const acuityPage = (u: unknown) => (/^https:\/\/[a-z0-9.-]*acuityscheduling\.com\//.test(String(u ?? "")) ? String(u) : "");

function row(a: Record<string, any>, now: number): BookingRow {
  const start = when(a.datetime);
  const canceled = Boolean(a.canceled);
  const open = !canceled && start - now > CHANGE_CLOSES_MS && (a.canClientCancel !== false || a.canClientReschedule !== false);
  return {
    id: String(a.id),
    session: String(a.type ?? "Your session"),
    time: String(a.datetime ?? ""),
    minutes: Number(a.duration) || 0,
    canceled,
    ...(open && acuityPage(a.confirmationPage) ? { change: acuityPage(a.confirmationPage) } : {}),
  };
}

export async function myBookings(q: Record<string, string | undefined>, ip: string): Promise<Result> {
  const id = String(q.r ?? "").trim().replace(/^#/, "");
  const email = String(q.e ?? "").trim().toLowerCase();
  const token = String(q.k ?? "").trim();
  if (!ID.test(id) || (!token && !EMAIL.test(email))) return { status: 400, body: { error: "Enter your booking reference and the email you booked with." } };
  if (!(await underLimit(ip, 20, "bookings"))) return { status: 429, body: { error: `Too many tries. Please wait an hour, or call us on ${PHONE}.` } };

  // 422, not 404: CloudFront shows the site's own 404 page for a 403 or 404, from the API too.
  const notFound: Result = { status: 422, body: { error: `We couldn't find a booking with that reference and email. Check both, or call us on ${PHONE}.` } };
  let asked: Record<string, any>;
  try {
    asked = await acuity(`appointments/${id}`);
  } catch (e) {
    if ([400, 404].includes((e as { status?: number }).status ?? 0)) return notFound;
    throw e;
  }
  const owner = String(asked.email ?? "").trim();
  const proven = token ? tokenMatches(await param(process.env.ACUITY_KEY_PARAM ?? ""), id, token) : Boolean(owner) && owner.toLowerCase() === email;
  if (!proven) return token ? { status: 422, body: { error: "This link has expired. Enter your email to see your bookings.", askEmail: true } } : notFound;

  // Their upcoming bookings under the same email (Acuity leaves out cancelled ones), and the one asked about whatever it is.
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Australia/Perth" });
  const now = Date.now();
  const upcoming = owner
    ? ((await acuity(`appointments?email=${encodeURIComponent(owner)}&minDate=${today}&max=25&direction=ASC`).catch(() => [])) as unknown as Record<string, any>[])
    : [];
  const all = [...(Array.isArray(upcoming) ? upcoming : []).filter((a) => String(a.email ?? "").trim().toLowerCase() === owner.toLowerCase())];
  if (!all.some((a) => String(a.id) === id)) all.push(asked);
  const rows = all
    .map((a) => row(a, now))
    .sort((a, b) => when(a.time) - when(b.time));
  return { status: 200, body: { firstName: String(asked.firstName ?? "").trim(), asked: id, bookings: rows } };
}
