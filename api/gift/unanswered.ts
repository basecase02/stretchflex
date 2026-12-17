// Stretch bookings made online whose client hasn't answered the questions after
// payment (closed the page, say), so nobody knows which therapist they need.
// Looked for every minute ({ action: "unanswered" }, see GiftUnanswered in
// infra/template.src.yaml). Five minutes after booking (the client's choice,
// 17 December 2026), and only if there is still no answer:
//
//   1. the booking goes under StretchFLEX, so it doesn't show a therapist who may be the wrong one
//   2. the studio is emailed, to call the client and assign a therapist
//   3. the client is emailed their booking details
//
// If the client answers later, the booking still moves to the right therapist
// (assignTherapist). Bookings the studio makes itself are left alone: Acuity
// doesn't mark them, so an online booking is one paid by card as it was made.
// One paid with a gift code or a package could be either: the studio is
// emailed, and nothing else happens.
import { FIELDS, STRETCH_TYPES } from "../../src/lib/session-questions";
import { assignTherapist, BILJANA, held, MARK, moveBooking, RAY, STRETCHFLEX, STUDIO, text } from "./answers";
import { acuity, dropLock, sendMail, takeLock } from "./services";

const ANSWER_MINUTES = 5;
/** Older bookings than this are never looked at. */
const DAY = 24 * 60 * 60_000;
/** How long a booking is remembered as dealt with, in seconds: longer than it is looked at. */
const KEEP = 3 * 86_400;
const PERTH = "Australia/Perth";
const EMAIL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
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
  let appt = await acuity(`appointments/${id}`);
  const online = !answered(appt) && (await paidOnline(appt));
  if (answered(appt) || (!online && !appt.certificate)) {
    settled.add(id);
    return false;
  }

  // Once per booking: from here on the therapist is the studio's choice, and is never changed back.
  if (!(await takeLock(`no-answer-${id}`, KEEP))) {
    settled.add(id);
    return false;
  }
  try {
    if (online && Number(appt.calendarID) !== STRETCHFLEX.calendar) {
      await moveBooking(appt, STRETCHFLEX.calendar).catch((e) => console.error("unanswered, keep under StretchFLEX", id, e));
      // They may have been answering just then: give that a moment, and let their answer win.
      await sleep(3000);
      appt = await acuity(`appointments/${id}`);
      if (answered(appt)) {
        if (held(appt, FIELDS.gender)) await assignTherapist(appt, held(appt, FIELDS.gender));
        settled.add(id);
        return false;
      }
    }
    const told = online && (await emailClient(appt));
    await sendMail(studioEmail(appt, online, told));
  } catch (e) {
    // The studio doesn't know yet: try again next minute (the client isn't emailed twice).
    await dropLock(`no-answer-${id}`);
    throw e;
  }
  settled.add(id);
  return true;
}

/** Sends the client their booking details, once; false if they couldn't be sent. */
async function emailClient(appt: Record<string, any>): Promise<boolean> {
  const to = String(appt.email ?? "").split(/[,;\s]+/).find((e) => EMAIL.test(e));
  if (!to) return false;
  if (!(await takeLock(`no-answer-client-${appt.id}`, KEEP))) return true;
  try {
    await sendMail({ to, ...clientEmail(appt) });
    return true;
  } catch (e) {
    console.error("booking details to the client", appt.id, e);
    return false;
  }
}

function studioEmail(appt: Record<string, any>, online: boolean, told: boolean) {
  const who = `${text(appt.firstName, 60)} ${text(appt.lastName, 60)}`.trim() || `booking ${appt.id}`;
  const now = text(appt.calendar, 60);
  const lines = [
    `${who} booked ${text(appt.type, 80)} and hasn't answered the questions after payment, so we don't know which therapist they need.`,
    `When: ${when(appt.datetime, { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" })}`,
    `Phone: ${text(appt.phone, 30) || "(not given)"}`,
    `Email: ${text(appt.email, 120) || "(not given)"}`,
    `Acuity booking: ${appt.id}, now under ${now}`,
    online
      ? `Please call them soon, then move the booking to Biljana or Ray in Acuity: until then, other clients can still book that time. If they answer online before you call, it moves by itself, so check Acuity first. ${told ? "They have been emailed their booking details." : "Their booking details couldn't be emailed to them."}`
      : "It was paid with a gift code or a package, so it may be one you made yourself. If not, please call them and check the therapist in Acuity.",
  ];
  return {
    to: STUDIO,
    subject: `No gender answer, now under ${now}: ${who}`,
    text: lines.join("\n\n"),
    html: lines.map((l) => `<p style="font:15px/1.5 sans-serif;margin:0 0 12px">${esc(l)}</p>`).join(""),
  };
}

/**
 * The booking as Acuity has it. No therapist's name: it isn't known yet. No
 * link to the booking in Acuity either: under StretchFLEX it offers no times
 * to change to, so the client is asked to reply or call instead.
 */
export function clientEmail(appt: Record<string, any>) {
  const day = when(appt.datetime, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const time = when(appt.datetime, { hour: "numeric", minute: "2-digit" });
  const name = text(appt.type, 80);
  const first = text(appt.firstName, 60);
  const details: [string, string][] = [
    ["Session", name],
    ["When", `${day}, ${time} (Perth time)`],
    ...(Number(appt.duration) > 0 ? [["Length", `${Number(appt.duration)} minutes`] as [string, string]] : []),
    ["Where", text(appt.location, 200) || "111 Trinity Arcade, 72 St Georges Terrace, Perth WA 6000"],
    ...(Number(appt.amountPaid) > 0 ? [["Paid", `$${Number(appt.amountPaid).toFixed(2)}`] as [string, string]] : []),
  ];
  const why = "We still need one answer, so we can match you with your therapist:";
  const question = "How do you describe your gender?";
  const how = "Please reply to this email, or call us on 0432 569 077. Need a different time? Tell us that too.";
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;padding:0;background:#e6eff8;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e6eff8;"><tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:18px;font-family:'Helvetica Neue',Arial,sans-serif;color:#06314e;">
<tr><td style="padding:30px 28px 6px;font-size:22px;line-height:30px;font-weight:bold;">Your StretchFLEX booking</td></tr>
<tr><td style="padding:0 28px 16px;font-size:16px;line-height:25px;">${first ? `Hi ${esc(first)}, here` : "Here"} are your booking details.</td></tr>
<tr><td style="padding:0 28px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #d5e0ea;">
${details.map(([k, v]) => `<tr><td valign="top" style="padding:11px 12px 11px 0;width:74px;font-size:14px;line-height:22px;color:#56707f;border-bottom:1px solid #d5e0ea;">${k}</td><td style="padding:11px 0;font-size:15px;line-height:22px;font-weight:bold;border-bottom:1px solid #d5e0ea;">${esc(v)}</td></tr>`).join("\n")}
</table></td></tr>
<tr><td style="padding:20px 28px 0;"><div style="padding:16px 18px;background:#e6eff8;border-radius:12px;font-size:15px;line-height:24px;">${why}<br><strong>${question}</strong><br>${how.replace("0432 569 077", '<a href="tel:0432569077" style="color:#0f75bc;font-weight:bold;white-space:nowrap;">0432 569 077</a>')}</div></td></tr>
<tr><td style="padding:20px 28px 28px;font-size:13px;line-height:21px;color:#56707f;">StretchFLEX · info@stretchflex.au · stretchflex.au</td></tr>
</table></td></tr></table></body></html>`;
  return {
    subject: `Your StretchFLEX booking: ${name}, ${when(appt.datetime, { weekday: "short", day: "numeric", month: "short" })}, ${time}`,
    html,
    text: [`${first ? `Hi ${first}, here` : "Here"} are your booking details.`, "", ...details.map(([k, v]) => `${k}: ${v}`), "", why, question, how, "", "StretchFLEX, info@stretchflex.au, stretchflex.au"].join("\n"),
    replyTo: STUDIO,
  };
}
