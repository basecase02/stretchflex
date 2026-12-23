// The emails the new system sends. Each returns subject, text and HTML; who it goes to is decided
// in ./notify.ts. Studio emails are plain and scannable: every fact on its own line, the client's
// email as Reply-To so the studio can answer straight away.
import { fullName, money, perth, refundRule, when, type Appt } from "./rules";

export type Mail = { subject: string; text: string; html: string };

const ADDRESS = "111 Trinity Arcade, 72 St Georges Terrace, Perth WA 6000";
const PHONE = "0432 569 077";
const SITE = "https://stretchflex.au";
const POLICY = `${SITE}/refund-and-cancellation-policy`;

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const clean = (v: unknown, max = 120) => String(v ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").trim().slice(0, max);

type Row = [label: string, value: string];

function layout(heading: string, intro: string, rows: Row[], after: string[] = [], button?: { href: string; label: string }): { text: string; html: string } {
  const shown = rows.filter(([, v]) => v);
  const text = [heading, "", intro, "", ...shown.map(([k, v]) => `${k}: ${v}`), ...(after.length ? ["", ...after] : []), ...(button ? ["", `${button.label}: ${button.href}`] : [])].join("\n");
  const html = `<!doctype html><html><body style="margin:0;background:#f4f7fb;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#06314e">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px">
<tr><td style="padding:24px 24px 8px;font-size:20px;font-weight:bold;color:#0f75bc">${esc(heading)}</td></tr>
<tr><td style="padding:0 24px 16px;font-size:15px;line-height:22px">${esc(intro)}</td></tr>
<tr><td style="padding:0 24px 8px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size:15px;line-height:22px">
${shown.map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;color:#56707f;vertical-align:top;white-space:nowrap">${esc(k)}</td><td style="padding:6px 0;font-weight:bold">${esc(v)}</td></tr>`).join("\n")}
</table></td></tr>
${after.map((p) => `<tr><td style="padding:8px 24px;font-size:14px;line-height:21px;color:#33505f">${esc(p)}</td></tr>`).join("\n")}
${button ? `<tr><td style="padding:16px 24px"><a href="${esc(button.href)}" style="display:inline-block;padding:12px 20px;border-radius:24px;background:#0f75bc;color:#ffffff;font-weight:bold;font-size:15px;text-decoration:none">${esc(button.label)}</a></td></tr>` : ""}
<tr><td style="padding:16px 24px 24px;font-size:12px;color:#8aa0ad">StretchFLEX · ${esc(ADDRESS)} · ${PHONE}</td></tr>
</table></body></html>`;
  return { text, html };
}

/** "With" for a booking: the therapist's calendar, or a note when it isn't with a therapist yet. */
const withWho = (calendar: unknown) => {
  const c = clean(calendar, 60);
  if (!c) return "";
  return /^stretchflex/i.test(c) ? `${c} (no therapist assigned yet)` : c;
};

const paidLine = (a: Appt) => {
  const paid = money(a.amountPaid);
  if (a.certificate) return `${paid ? `${paid}, ` : ""}code ${clean(a.certificate, 40)} used`;
  if (paid) return paid;
  return String(a.paid) === "yes" ? "Paid" : `Not paid yet${money(a.price) ? ` (${money(a.price)})` : ""}`;
};

const clientRows = (a: Appt): Row[] => [
  ["Client", clean(fullName(a), 80) || "(no name)"],
  ["Phone", clean(a.phone, 30) || "(not given)"],
  ["Email", clean(a.email, 120) || "(not given)"],
];

/* ─────────────── To the studio ─────────────── */

export function studioNew(a: Appt): Mail {
  const who = clean(fullName(a), 80) || `booking ${a.id}`;
  const session = clean(a.type, 80) || "A session";
  const at = perth(a.datetime);
  return {
    subject: `New booking: ${who}, ${session}, ${at}`,
    ...layout("New booking", "A client booked online, and it's in Acuity.", [
      ...clientRows(a),
      ["Session", session],
      ["When", `${at}, Perth time`],
      ["With", withWho(a.calendar)],
      ["Paid", paidLine(a)],
      ["Acuity booking", String(a.id)],
    ], ["Reply to this email to write to the client."]),
  };
}

export function studioRescheduled(a: Appt, was: { datetime: string; calendar: string }): Mail {
  const who = clean(fullName(a), 80) || `booking ${a.id}`;
  const session = clean(a.type, 80) || "A session";
  const at = perth(a.datetime);
  return {
    subject: `Rescheduled: ${who}, ${session}, now ${at}`,
    ...layout("Booking rescheduled", "A booking has moved to a new time.", [
      ...clientRows(a),
      ["Session", session],
      ["Was", `${perth(was.datetime)}${was.calendar ? `, with ${withWho(was.calendar)}` : ""}`],
      ["Now", `${at}, Perth time`],
      ["With", withWho(a.calendar)],
      ["Acuity booking", String(a.id)],
    ], ["If you made this change in Acuity yourself, there's nothing to do."]),
  };
}

export function studioCancelled(a: Appt, nowMs: number): Mail {
  const who = clean(fullName(a), 80) || `booking ${a.id}`;
  const session = clean(a.type, 80) || "A session";
  const at = perth(a.datetime);
  const hours = (when(a.datetime) - nowMs) / 3_600_000;
  const notice = Number.isFinite(hours) ? (hours <= 0 ? "after the session started" : `about ${Math.round(hours)} hours before the session`) : "";
  const paid = money(a.amountPaid);
  return {
    subject: `Cancelled: ${who}, ${session}, ${at}`,
    ...layout("Booking cancelled", "A booking has been cancelled. The time is free again in Acuity.", [
      ...clientRows(a),
      ["Session", session],
      ["Was booked for", `${at}, Perth time`],
      ["With", withWho(a.calendar)],
      ["Paid", paid || (a.certificate ? `code ${clean(a.certificate, 40)}` : "Nothing paid")],
      ["Cancelled", notice],
      ["Refund policy", Number.isFinite(hours) ? refundRule(hours) : ""],
      ["Acuity booking", String(a.id)],
    ], [paid ? "If a refund is due, give it in Square." : "", "If you cancelled it in Acuity yourself, there's nothing to do."].filter(Boolean)),
  };
}

/** An order in Acuity's own checkout: a package, membership or gift certificate. */
export type Order = { id: number; title?: string; total?: string; status?: string; time?: string; firstName?: string; lastName?: string; email?: string; phone?: string };

export function studioSale(o: Order): Mail {
  const who = clean(fullName(o), 80) || `order ${o.id}`;
  const what = clean(o.title, 100) || "A purchase";
  return {
    subject: `New sale: ${what}, ${who}${money(o.total) ? `, ${money(o.total)}` : ""}`,
    ...layout("New sale", "Someone bought from the StretchFLEX shop in Acuity.", [
      ["Bought", what],
      ["Total", money(o.total)],
      ["Buyer", who],
      ["Phone", clean(o.phone, 30)],
      ["Email", clean(o.email, 120)],
      ["Status", clean(o.status, 30)],
      ["Acuity order", String(o.id)],
    ], ["Reply to this email to write to the buyer."]),
  };
}

/* ─────────────── To the client (only once Acuity's own client emails are switched off) ─────────────── */

const manage = (a: Appt) =>
  /^https:\/\/[a-z0-9.-]*acuityscheduling\.com\//.test(String(a.confirmationPage ?? "")) ? { href: String(a.confirmationPage), label: "Change or cancel" } : undefined;

const policyText = "Changes: 48 hours' notice for a full refund or free reschedule; 24 to 48 hours for a free reschedule or 50% refund; under 24 hours or no-shows are charged in full.";

export function clientBooked(a: Appt): Mail {
  const first = clean(a.firstName, 40);
  const session = clean(a.type, 80) || "Your session";
  const at = perth(a.datetime);
  return {
    subject: `Booked: ${session}, ${at}`,
    ...layout(first ? `You're booked, ${first}` : "You're booked", "Here are your booking details.", [
      ["Session", session],
      ["When", `${at}, Perth time`],
      ["With", /^stretchflex/i.test(clean(a.calendar)) ? "" : clean(a.calendar, 60)],
      ["Where", ADDRESS],
      ["Paid", money(a.amountPaid)],
      ["Booking number", String(a.id)],
    ], ["Wear comfortable clothes you can move in, and please arrive 5 minutes early.", policyText, `Questions? Call ${PHONE} or reply to this email.`], manage(a)),
  };
}

export function clientRescheduled(a: Appt, was: { datetime: string }): Mail {
  const session = clean(a.type, 80) || "Your session";
  const at = perth(a.datetime);
  return {
    subject: `Changed: ${session}, now ${at}`,
    ...layout("Your booking has moved", "Your booking has a new time.", [
      ["Session", session],
      ["Was", perth(was.datetime)],
      ["Now", `${at}, Perth time`],
      ["Where", ADDRESS],
      ["Booking number", String(a.id)],
    ], [`If you didn't ask for this change, call us on ${PHONE}.`], manage(a)),
  };
}

export function clientCancelled(a: Appt): Mail {
  const session = clean(a.type, 80) || "Your session";
  return {
    subject: `Cancelled: ${session}, ${perth(a.datetime)}`,
    ...layout("Your booking is cancelled", "Your booking has been cancelled.", [
      ["Session", session],
      ["Was booked for", `${perth(a.datetime)}, Perth time`],
      ["Booking number", String(a.id)],
    ], [`Any refund follows our policy: ${POLICY}`, `Want another time? Book at ${SITE}/book-your-session or call ${PHONE}.`]),
  };
}

export function clientReminder(a: Appt): Mail {
  const first = clean(a.firstName, 40);
  const session = clean(a.type, 80) || "Your session";
  const at = perth(a.datetime);
  return {
    subject: `Tomorrow: ${session}, ${at}`,
    ...layout(first ? `See you soon, ${first}` : "See you soon", "A reminder of your booking.", [
      ["Session", session],
      ["When", `${at}, Perth time`],
      ["Where", ADDRESS],
    ], ["Trinity Arcade runs between St Georges Terrace and Hay Street Mall.", policyText], manage(a)),
  };
}

/* ─────────────── To Basecase (and the studio, once live) ─────────────── */

export type DayReport = {
  day: string;
  events: { at: string; line: string }[];
  emails: { sent: number; delivered: number; problems: string[] };
  today: { at: string; line: string }[];
  webhooks: string;
};

export function dailySummary(r: DayReport): Mail {
  const lines = [
    `Bookings and changes on ${r.day}: ${r.events.length || "none"}`,
    ...r.events.map((e) => `  ${e.at}  ${e.line}`),
    "",
    `Emails: ${r.emails.sent} sent, ${r.emails.delivered} confirmed delivered, ${r.emails.problems.length} problem${r.emails.problems.length === 1 ? "" : "s"}`,
    ...r.emails.problems.map((p) => `  ${p}`),
    "",
    `Today's sessions: ${r.today.length || "none"}`,
    ...r.today.map((t) => `  ${t.at}  ${t.line}`),
    "",
    `Acuity webhooks: ${r.webhooks}`,
  ];
  const text = lines.join("\n");
  const html = `<!doctype html><html><body style="font-family:Arial,Helvetica,sans-serif;color:#06314e;padding:16px"><pre style="font:14px/1.6 Arial,Helvetica,sans-serif;white-space:pre-wrap">${esc(text)}</pre></body></html>`;
  const flag = r.emails.problems.length || !/^all on/.test(r.webhooks) ? " (needs a look)" : "";
  return { subject: `StretchFLEX daily summary, ${r.day}${flag}`, text, html };
}
