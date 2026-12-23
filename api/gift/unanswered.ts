// Stretch bookings made online with no gender answer, so the therapist is
// Acuity's choice, not the studio's rule (src/lib/therapist.ts). The website
// asks the gender before the times and saves it as the booking is made, so this
// is almost always a booking made on Acuity's own scheduling page. Looked for
// every minute ({ action: "unanswered" }, see GiftUnanswered in
// infra/template.src.yaml), five minutes after booking: the studio is emailed,
// once, to check the therapist with the client.
//
// Nothing else happens (the studio's rules, 23 December 2026): the booking is
// never moved (moving it off the therapist's calendar would free that time for
// someone else), and the client is never emailed about it, least of all asked
// their gender. Bookings the studio makes itself are left alone: Acuity doesn't
// mark them, so an online booking is one paid by card as it was made. One paid
// with a gift code or a package could be either: the studio is emailed too.
import { FIELDS, STRETCH_TYPES } from "../../src/lib/session-questions";
import { BILJANA, held, MARK, RAY, STRETCHFLEX, STUDIO, text } from "./answers";
import { acuity, dropLock, sendMail, takeLock } from "./services";

const ANSWER_MINUTES = 5;
/** Older bookings than this are never looked at. */
const DAY = 24 * 60 * 60_000;
/** How long a booking is remembered as dealt with, in seconds: longer than it is looked at. */
const KEEP = 3 * 86_400;
const PERTH = "Australia/Perth";

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const when = (datetime: string, options: Intl.DateTimeFormatOptions) => new Date(datetime).toLocaleString("en-AU", { timeZone: PERTH, ...options });

/** Bookings that need nothing more, so they aren't read again every minute (for as long as this copy of the function runs). */
const settled = new Set<string>();

const answered = (appt: Record<string, any>) => Boolean(held(appt, FIELDS.gender)) || String(appt.notes ?? "").includes(MARK);

/** Paid by card as it was booked: that only happens online. */
async function paidOnline(appt: Record<string, any>): Promise<boolean> {
  const payments = (await acuity(`appointments/${appt.id}/payments`)) as unknown as any[];
  const made = new Date(appt.datetimeCreated).getTime();
  return Array.isArray(payments) && payments.some((p) => p.processor && Math.abs(new Date(p.created).getTime() - made) < 60_000);
}

export async function sweepUnanswered(): Promise<{ unanswered: number }> {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: PERTH });
  const list = (await acuity(`appointments?minDate=${today}&max=1000&excludeForms=true`)) as unknown as any[];
  let unanswered = 0;
  for (const a of list) {
    const age = Date.now() - new Date(a.datetimeCreated).getTime();
    if (!(age >= ANSWER_MINUTES * 60_000 && age < DAY) || !(new Date(a.datetime).getTime() > Date.now())) continue;
    if (a.canceled || settled.has(String(a.id)) || !STRETCH_TYPES.includes(Number(a.appointmentTypeID))) continue;
    if (![BILJANA, RAY, STRETCHFLEX].some((t) => t.calendar === Number(a.calendarID))) continue;
    try {
      if (await chase(String(a.id))) unanswered++;
    } catch (e) {
      console.error("unanswered", a.id, e);
    }
  }
  return { unanswered };
}

async function chase(id: string): Promise<boolean> {
  const appt = await acuity(`appointments/${id}`);
  const online = !answered(appt) && (await paidOnline(appt));
  if (answered(appt) || (!online && !appt.certificate)) {
    settled.add(id);
    return false;
  }
  // Once per booking.
  if (!(await takeLock(`no-answer-${id}`, KEEP))) {
    settled.add(id);
    return false;
  }
  try {
    await sendMail(studioEmail(appt, online));
  } catch (e) {
    // The studio doesn't know yet: try again next minute.
    await dropLock(`no-answer-${id}`);
    throw e;
  }
  settled.add(id);
  return true;
}

function studioEmail(appt: Record<string, any>, online: boolean) {
  const who = `${text(appt.firstName, 60)} ${text(appt.lastName, 60)}`.trim() || `booking ${appt.id}`;
  const now = text(appt.calendar, 60);
  const lines = [
    `${who} booked ${text(appt.type, 80)} without saying their gender (most likely on Acuity's own page, not the website), so the therapist, ${now}, is Acuity's choice.`,
    `When: ${when(appt.datetime, { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" })}`,
    `Phone: ${text(appt.phone, 30) || "(not given)"}`,
    `Email: ${text(appt.email, 120) || "(not given)"}`,
    `Acuity booking: ${appt.id}, with ${now}`,
    online
      ? "Please check the therapist with them and move the booking in Acuity if it should be with the other one. The booking hasn't been moved, and they haven't been emailed about it."
      : "It was paid with a gift code or a package, so it may be one you made yourself. If not, please check the therapist with them in Acuity.",
  ];
  return {
    to: STUDIO,
    subject: `Check the therapist: ${who}, with ${now}`,
    text: lines.join("\n\n"),
    html: lines.map((l) => `<p style="font:15px/1.5 sans-serif;margin:0 0 12px">${esc(l)}</p>`).join(""),
  };
}
