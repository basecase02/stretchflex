// The emails the new system sends. Each returns subject, text, HTML and any attachment; who it
// goes to is decided in ./notify.ts.
//
// Client emails carry the site's look: the blue framed panel, Lilita One headlines (with sturdy
// fallbacks, as most mail apps don't load web fonts), and the session's time set large, as it's
// the one thing a client looks for. Every booking email has the way to reschedule or cancel
// (Acuity's own page for that booking) and says until when that works online.
// Studio emails are plain and scannable: every fact on its own line, the client's answers from
// "Before your session", and the client as Reply-To.
// Tables and inline styles throughout, so they hold up in Gmail, Outlook and Apple Mail.
import { ADDRESS, INTRO_SESSION, PHONE, SESSIONS, SITE_URL } from "../../src/content/site";
import { ASKING_TYPES, LIGHT_NOTE, LIGHT_TYPES } from "../../src/lib/session-questions";
import { FIELDS } from "../../src/lib/session-questions";
import { answer, fullName, isStretch, money, perth, perthDay, refundRule, when, type Appt, type Maker } from "./rules";

export type Attachment = { name: string; type: string; content: string };
export type Mail = { subject: string; text: string; html: string; attachments?: Attachment[] };
/** What a template needs besides the booking. */
export type Ctx = {
  therapist: string;
  nowMs: number;
  by: Maker;
  sequence?: number;
  /** The client's one-click link to their bookings page (/my-bookings?r=…&k=…). */
  bookings?: string;
  /** The client's link to the questions for their therapist (/before-your-session?r=…&k=…), while unanswered. */
  questions?: string;
  /** Cancelled before the studio's New booking email went (it waits, briefly, for the therapist). */
  early?: boolean;
};

/** The link to the questions, in a client's email, while they're unanswered. */
const askBlock = (a: Appt, c: Ctx) =>
  c.questions && ASKING_TYPES.includes(Number(a.appointmentTypeID)) && !answer(a, FIELDS.health)
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:4px 0 18px;"><tr><td bgcolor="${ROSE}" style="background:${ROSE};border-radius:18px;padding:18px 20px;font-family:${SANS};color:${NAVY};">
<div style="font-family:${DISPLAY};font-size:18px;line-height:22px;padding-bottom:6px;">Help your therapist prepare</div><div style="font-size:15px;line-height:22px;padding-bottom:12px;">A few questions about injuries and what you'd like to work on. It takes about a minute.</div>
<a href="${esc(c.questions)}" style="display:inline-block;padding:12px 22px;border-radius:999px;background:${NAVY};font-size:15px;line-height:20px;font-weight:700;color:#ffffff;text-decoration:none;">Answer the questions</a></td></tr></table>`
    : "";
const askText = (a: Appt, c: Ctx) =>
  c.questions && ASKING_TYPES.includes(Number(a.appointmentTypeID)) && !answer(a, FIELDS.health)
    ? `Help your therapist prepare: a few questions about injuries and what you'd like to work on, about a minute: ${c.questions}`
    : "";

/** The booking reference, linked to the client's bookings page. */
const refRow = (a: Appt, c: Ctx): Row => ["Booking reference", String(a.id), c.bookings, "See your bookings"];
const refText = (a: Appt, c: Ctx) => [`Booking reference: ${a.id}`, c.bookings ? `Your bookings: ${c.bookings}` : ""];

const PERTH = "Australia/Perth";
const POLICY = `${SITE_URL}/refund-and-cancellation-policy`;
const BOOK = `${SITE_URL}/book-your-session`;
const MAP = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("StretchFLEX, Trinity Arcade, 72 St Georges Terrace, Perth WA 6000")}`;
const PLACE = "StretchFLEX, 111 Trinity Arcade, 72 St Georges Terrace, Perth";

const NAVY = "#06314e";
const BLUE = "#0f75bc";
const RED = "#ef4036";
const ROSE = "#e6eff8";
const GROUND = "#dde7f1";
const SOFT = "#3e5c70";
const RULE = "#d6e2ec";
const DISPLAY = "'Lilita One','Arial Rounded MT Bold','Arial Black',Arial,sans-serif";
const SANS = "'Albert Sans','Helvetica Neue',Helvetica,Arial,sans-serif";

const esc = (t: unknown) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const clean = (v: unknown, max = 120) => String(v ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

/* ─────────────── Dates, in Perth time ─────────────── */

function parts(t: string) {
  const d = new Date(when(t));
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-AU", { timeZone: PERTH, weekday: "long", day: "numeric", month: "long" }).formatToParts(d).map((x) => [x.type, x.value]));
  const time = d.toLocaleTimeString("en-AU", { timeZone: PERTH, hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s+/g, " ").toLowerCase();
  return { day: `${p.weekday} ${p.day} ${p.month}`, short: perth(t).split(", ")[0], time };
}
/** "today", "tomorrow" or "on Tuesday 5 January", for a session seen from now. */
function relative(t: string, nowMs: number) {
  const day = perthDay(when(t));
  if (day === perthDay(nowMs)) return "today";
  if (day === perthDay(nowMs + 86_400_000)) return "tomorrow";
  return `on ${parts(t).day}`;
}
/** Until when the client can change it online: Acuity allows that up to 24 hours before. */
function changeLine(a: Appt, nowMs: number) {
  const cutoff = when(a.datetime) - 24 * 3_600_000;
  if (!Number.isFinite(cutoff)) return `To change your booking, call us on ${PHONE.label}.`;
  if (nowMs >= cutoff) return `Online changes close 24 hours before a session, so to change this one, please call us on ${PHONE.label}.`;
  const c = new Date(cutoff).toISOString();
  return `You can reschedule or cancel online until ${relative(c, nowMs).replace(/^on /, "")} at ${parts(c).time}. After that, please call us on ${PHONE.label}.`;
}

/* ─────────────── The booking's facts ─────────────── */

const sessionOf = (a: Appt) => [...SESSIONS, INTRO_SESSION].find((s) => s.acuityId === Number(a.appointmentTypeID));
const sessionName = (a: Appt) => sessionOf(a)?.name.replace(/: first visit$/, " (first visit)") ?? (clean(a.type, 80) || "Your session");
const minutes = (a: Appt) => Number(a.duration) || parseInt(sessionOf(a)?.duration ?? "", 10) || 30;
const length = (a: Appt) => sessionOf(a)?.duration ?? `${minutes(a)} minutes`;
const firstVisit = (a: Appt) => Number(a.appointmentTypeID) === INTRO_SESSION.acuityId || /^yes/i.test(answer(a, FIELDS.firstVisit));
const isLight = (a: Appt) => LIGHT_TYPES.includes(Number(a.appointmentTypeID));
const manage = (a: Appt) => (/^https:\/\/[a-z0-9.-]*acuityscheduling\.com\//.test(String(a.confirmationPage ?? "")) ? String(a.confirmationPage) : "");

const paidLine = (a: Appt) => {
  const paid = money(a.amountPaid);
  if (a.certificate) return `${paid ? `${paid}, ` : ""}code ${clean(a.certificate, 40)} applied`;
  if (paid) return paid;
  return String(a.paid) === "yes" ? "Paid" : "";
};

function googleCalendar(a: Appt, therapist: string) {
  const start = when(a.datetime);
  const f = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const details = [therapist ? `With ${therapist}.` : "", "Bring a clean pair of socks.", manage(a) ? `Reschedule or cancel: ${manage(a)}` : ""].filter(Boolean).join("\n");
  const q = new URLSearchParams({ action: "TEMPLATE", text: `${sessionName(a)} at StretchFLEX`, dates: `${f(start)}/${f(start + minutes(a) * 60_000)}`, location: ADDRESS, details });
  return `https://calendar.google.com/calendar/render?${q}`;
}

/**
 * An .ics for Apple Calendar and Outlook. The same UID with a higher SEQUENCE updates it after a change.
 * `cancelled`: the same event, cancelled (METHOD:CANCEL, which RFC 5546 gives for taking back a
 * published event), so opening it takes the session out of the calendar it was added to.
 */
export function icsFile(a: Appt, therapist: string, sequence = 0, cancelled = false): Attachment {
  const start = when(a.datetime);
  const f = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const txt = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  const fold = (line: string) => line.match(/.{1,72}/g)!.join("\r\n ");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//StretchFLEX//Bookings//EN",
    "CALSCALE:GREGORIAN",
    cancelled ? "METHOD:CANCEL" : "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:acuity-${a.id}@stretchflex.au`,
    ...(cancelled ? ["ORGANIZER;CN=StretchFLEX:mailto:info@stretchflex.au"] : []),
    `SEQUENCE:${sequence}`,
    `DTSTAMP:${f(Date.now())}`,
    `DTSTART:${f(start)}`,
    `DTEND:${f(start + minutes(a) * 60_000)}`,
    `SUMMARY:${txt(`${sessionName(a)} at StretchFLEX`)}`,
    `LOCATION:${txt(ADDRESS)}`,
    `DESCRIPTION:${txt([therapist ? `With ${therapist}.` : "", "Bring a clean pair of socks.", manage(a) ? `Reschedule or cancel: ${manage(a)}` : `Changes: ${PHONE.label}`].filter(Boolean).join("\n"))}`,
    ...(manage(a) ? [`URL:${manage(a)}`] : []),
    cancelled ? "STATUS:CANCELLED" : "STATUS:CONFIRMED",
    ...(cancelled ? [] : ["BEGIN:VALARM", "TRIGGER:-PT2H", "ACTION:DISPLAY", `DESCRIPTION:${txt(`${sessionName(a)} at StretchFLEX`)}`, "END:VALARM"]),
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  const method = cancelled ? "CANCEL" : "PUBLISH";
  return { name: cancelled ? "stretchflex-cancelled.ics" : "stretchflex-booking.ics", type: `text/calendar; charset=utf-8; method=${method}`, content: lines.map(fold).join("\r\n") + "\r\n" };
}

/* ─────────────── Building blocks (HTML) ─────────────── */

function logo() {
  const src = process.env.LOGO_SRC || (process.env.ASSET_BASE ? `${process.env.ASSET_BASE}/logo.png` : "");
  if (src) return `<img src="${esc(src)}" width="168" height="36" alt="StretchFLEX" style="display:block;border:0;outline:none;font-family:Arial,sans-serif;font-size:24px;font-weight:bold;font-style:italic;color:${BLUE};">`;
  return `<span style="font-family:'Arial Black',Arial,sans-serif;font-size:24px;font-weight:900;font-style:italic;color:${BLUE};">Stretch</span><span style="font-family:'Arial Black',Arial,sans-serif;font-size:24px;font-weight:900;font-style:italic;color:${RED};">FLEX</span>`;
}

function page(o: { title: string; preheader: string; hero?: string; body: string; why: string; unsubscribe?: string }) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>${esc(o.title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Albert+Sans:wght@400;600;700&amp;family=Lilita+One&amp;display=swap" rel="stylesheet">
<style>
@media (max-width:620px){
 .pad{padding-left:22px!important;padding-right:22px!important}
 .hero{padding:26px 22px 26px!important}
 .big{font-size:46px!important;line-height:48px!important}
 .h1{font-size:28px!important;line-height:32px!important}
 .stack,.stack tbody,.stack tr,.stack td{display:block!important;width:100%!important}
 .stack td.gap{height:10px!important}
 .btn a{display:block!important;text-align:center!important}
 .lab{width:96px!important}
}
a{color:${BLUE}}
</style></head>
<body style="margin:0;padding:0;background:${GROUND};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;">${esc(o.preheader)}${"&#8199;&#65279;&#847; ".repeat(40)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${GROUND}" style="background:${GROUND};">
<tr><td align="center" style="padding:28px 12px 36px;">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;">
<tr><td style="padding:0 6px 18px;">${logo()}</td></tr>
<tr><td bgcolor="#ffffff" style="background:#ffffff;border-radius:28px;padding:10px;">
${o.hero ?? ""}
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td class="pad" style="padding:${o.hero ? "26px" : "22px"} 26px 26px;font-family:${SANS};color:${NAVY};font-size:15px;line-height:23px;">
${o.body}
</td></tr></table>
</td></tr>
<tr><td style="padding:20px 8px 0;font-family:${SANS};font-size:12px;line-height:19px;color:${SOFT};">
StretchFLEX, ${esc(ADDRESS)}<br>
<a href="${PHONE.href}" style="color:${SOFT};">${PHONE.label}</a> &nbsp;|&nbsp; <a href="mailto:info@stretchflex.au" style="color:${SOFT};">info@stretchflex.au</a> &nbsp;|&nbsp; <a href="${SITE_URL}" style="color:${SOFT};">stretchflex.au</a><br>
${esc(o.why)}${o.unsubscribe ? `<br><a href="${esc(o.unsubscribe)}" style="color:${SOFT};">Unsubscribe from these emails</a>` : ""}
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

/** The blue framed panel with the session's time large (or navy, for a cancellation). */
function hero(o: { heading: string; day?: string; time?: string; line?: string; was?: string; tone?: "blue" | "navy" }) {
  const bg = o.tone === "navy" ? NAVY : BLUE;
  const image = o.tone === "navy" ? "" : "background-image:radial-gradient(115% 80% at 50% 20%,#1b87d4 0%,#0f75bc 46%,#0b63a3 100%);";
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td class="hero" bgcolor="${bg}" style="background:${bg};${image}border-radius:22px;padding:30px 30px 30px;font-family:${SANS};color:#ffffff;">
<div class="h1" style="font-family:${DISPLAY};font-size:32px;line-height:36px;color:#ffffff;">${esc(o.heading)}</div>
${o.day ? `<div style="padding-top:22px;font-size:17px;line-height:22px;font-weight:700;color:#d9ebf9;">${esc(o.day)}</div>` : ""}
${o.time ? `<div class="big" style="font-family:${DISPLAY};font-size:58px;line-height:60px;color:#ffffff;">${esc(o.time)}</div>` : ""}
${o.line ? `<div style="padding-top:${o.time ? "10px" : "16px"};font-size:16px;line-height:23px;color:#e6f1fb;">${esc(o.line)}</div>` : ""}
${o.was ? `<div style="padding-top:12px;font-size:14px;line-height:20px;color:#bcd9f0;">Was <span style="text-decoration:line-through;">${esc(o.was)}</span></div>` : ""}
</td></tr></table>`;
}

type Row = [label: string, value: string, href?: string, linkText?: string];
function rows(list: Row[]) {
  const shown = list.filter(([, v]) => v);
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 20px;">
${shown
  .map(
    ([k, v, href, linkText], i) => `<tr><td class="lab" valign="top" style="padding:10px 14px 10px 0;width:128px;font-family:${SANS};font-size:14px;line-height:21px;color:${SOFT};${i ? `border-top:1px solid ${RULE};` : ""}">${esc(k)}</td>
<td valign="top" style="padding:10px 0;font-family:${SANS};font-size:15px;line-height:21px;font-weight:600;color:${NAVY};${i ? `border-top:1px solid ${RULE};` : ""}">${
      href && /^(tel|mailto):/.test(href)
        ? `<a href="${esc(href)}" style="font-weight:600;color:${BLUE};text-decoration:none;">${esc(v)}</a>`
        : `${esc(v)}${href ? `<br><a href="${esc(href)}" style="font-weight:600;color:${BLUE};">${esc(linkText ?? "Get directions")}</a>` : ""}`
    }</td></tr>`,
  )
  .join("\n")}
</table>`;
}

function buttons(list: [href: string, label: string][]) {
  const shown = list.filter(([href]) => href);
  if (!shown.length) return "";
  const one = ([href, label]: [string, string], i: number) =>
    `<td class="btn" style="border-radius:999px;background:${i === 0 ? NAVY : ROSE};"><a href="${esc(href)}" style="display:inline-block;padding:14px 24px;font-family:${SANS};font-size:15px;line-height:20px;font-weight:700;color:${i === 0 ? "#ffffff" : NAVY};text-decoration:none;border-radius:999px;">${esc(label)}</a></td>`;
  return `<table role="presentation" class="stack" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 14px;"><tr>${shown.map((b, i) => (i ? `<td class="gap" style="width:10px;"></td>` : "") + one(b, i)).join("")}</tr></table>`;
}

const p = (t: string, style = "") => `<p style="margin:0 0 14px;font-family:${SANS};font-size:15px;line-height:23px;color:${NAVY};${style}">${t}</p>`;
const small = (t: string) => p(t, `font-size:13px;line-height:20px;color:${SOFT};`);
const h2 = (t: string) => `<div style="padding:10px 0 10px;font-family:${DISPLAY};font-size:22px;line-height:26px;color:${NAVY};">${esc(t)}</div>`;
const rule = `<div style="height:1px;line-height:1px;font-size:1px;background:${RULE};margin:8px 0 18px;">&nbsp;</div>`;
const panel = (heading: string, text: string) =>
  `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:4px 0 18px;"><tr><td bgcolor="${ROSE}" style="background:${ROSE};border-radius:18px;padding:18px 20px;font-family:${SANS};color:${NAVY};">
<div style="font-family:${DISPLAY};font-size:18px;line-height:22px;padding-bottom:6px;">${esc(heading)}</div><div style="font-size:15px;line-height:22px;">${esc(text)}</div></td></tr></table>`;

/* ─────────────── Shared wording (the site's own, from First Time Visitors and FAQs) ─────────────── */

const SOCKS = "Socks are compulsory, for hygiene and grip: bring a clean, unworn pair to change into before your session. Forgot yours? StretchFLEX grip socks are $15 at reception.";
const WEAR = "Comfortable, flexible activewear. You stay clothed for the whole session.";
const WEAR_LIGHT = "For light sessions, light-coloured activewear works best: denim and dark, heavy fabrics block the light.";
const ARRIVE = "Eat lightly in the one to two hours before, bring a water bottle, and arrive 5 to 10 minutes early.";
const FIND = "Trinity Arcade runs between St Georges Terrace and Hay Street Mall, a short walk from Perth Underground and Elizabeth Quay stations.";
const FIRST =
  "We start with a short check-in about your goals and any injuries, and a gentle movement check. Then your therapist guides you through the stretching, finishing with a few simple stretches to do at home. You'll feel a stretch, never pain.";
const POLICY_TEXT =
  "Our cancellation policy: with 48 hours' notice or more, a full refund or a free reschedule; with 24 to 48 hours, a free reschedule or a 50% refund; under 24 hours, or a no-show, the session is charged in full.";
const WHY_CLIENT = "You're receiving this because you have a booking with StretchFLEX.";

function prep(a: Appt) {
  const items: [string, string][] = [
    ["Bring clean socks.", SOCKS],
    ["Wear activewear.", isLight(a) ? `${WEAR} ${WEAR_LIGHT}` : WEAR],
    ["Eat light, arrive early.", ARRIVE],
    ["Finding us.", FIND],
  ];
  return [
    h2("Before you come"),
    ...items.map(([lead, text]) => p(`<strong>${esc(lead)}</strong> ${esc(text)}`)),
    isLight(a) ? small(esc(LIGHT_NOTE)) : "",
  ].join("\n");
}

const sessionLine = (a: Appt, therapist: string) => `${sessionName(a)}, ${length(a)}${therapist ? `, with ${therapist}` : ""}`;
const noTherapistYet = (a: Appt, therapist: string) => (!therapist && isStretch(a) ? p("We'll be in touch to confirm your therapist before your session.") : "");

/* ─────────────── To the client ─────────────── */

export function clientBooked(a: Appt, c: Ctx): Mail {
  const first = clean(a.firstName, 40);
  const t = parts(a.datetime);
  const name = sessionName(a);
  const html = page({
    title: "You're booked",
    preheader: "Bring a clean pair of socks and arrive 5 to 10 minutes early. Everything you need is inside.",
    hero: hero({ heading: first ? `You're booked in, ${first}.` : "You're booked in.", day: t.day, time: t.time, line: sessionLine(a, c.therapist) }),
    body: [
      noTherapistYet(a, c.therapist),
      rows([["Where", PLACE, MAP], refRow(a, c), ["Paid", paidLine(a)]]),
      buttons([[manage(a), "Reschedule or cancel"], [googleCalendar(a, c.therapist), "Add to Google Calendar"]]),
      small(`${esc(changeLine(a, c.nowMs))} The calendar file attached works with Apple Calendar and Outlook.`),
      askBlock(a, c),
      rule,
      firstVisit(a) ? panel("Your first session", FIRST) : "",
      prep(a),
      rule,
      small(`${esc(POLICY_TEXT)} <a href="${POLICY}" style="color:${BLUE};">Read the full policy</a>.`),
      p(`See you soon,<br>The StretchFLEX team`, "margin:6px 0 0;"),
    ].join("\n"),
    why: WHY_CLIENT,
  });
  const text = [
    first ? `You're booked in, ${first}.` : "You're booked in.",
    "",
    `${t.day}, ${t.time} (Perth time)`,
    sessionLine(a, c.therapist),
    !c.therapist && isStretch(a) ? "We'll be in touch to confirm your therapist before your session." : "",
    "",
    `Where: ${PLACE}`,
    `Directions: ${MAP}`,
    ...refText(a, c),
    paidLine(a) ? `Paid: ${paidLine(a)}` : "",
    "",
    manage(a) ? `Reschedule or cancel: ${manage(a)}` : "",
    changeLine(a, c.nowMs),
    "",
    askText(a, c),
    "",
    firstVisit(a) ? `Your first session\n${FIRST}\n` : "",
    "Before you come",
    `- Bring clean socks. ${SOCKS}`,
    `- Wear activewear. ${isLight(a) ? `${WEAR} ${WEAR_LIGHT}` : WEAR}`,
    `- Eat light, arrive early. ${ARRIVE}`,
    `- Finding us. ${FIND}`,
    isLight(a) ? LIGHT_NOTE : "",
    "",
    `${POLICY_TEXT} ${POLICY}`,
    "",
    "See you soon,",
    "The StretchFLEX team",
  ];
  return { subject: `You're booked: ${name}, ${t.short} at ${t.time}`, text: tidy(text), html, attachments: [icsFile(a, c.therapist, c.sequence ?? 0)] };
}

export function clientRescheduled(a: Appt, was: { datetime: string }, c: Ctx): Mail {
  const t = parts(a.datetime);
  const w = parts(was.datetime);
  const name = sessionName(a);
  const html = page({
    title: "Your session has a new time",
    preheader: `Moved from ${w.short} at ${w.time}. Your calendar file is attached.`,
    hero: hero({ heading: "Your session has a new time.", day: t.day, time: t.time, line: sessionLine(a, c.therapist), was: `${w.day} at ${w.time}` }),
    body: [
      rows([["Where", PLACE, MAP], refRow(a, c)]),
      buttons([[manage(a), "Reschedule or cancel"], [googleCalendar(a, c.therapist), "Add to Google Calendar"]]),
      small(`${esc(changeLine(a, c.nowMs))} The calendar file attached replaces the old time in Apple Calendar and Outlook.`),
      p(`If you didn't ask for this change, call us on <a href="${PHONE.href}" style="color:${BLUE};font-weight:700;">${PHONE.label}</a> and we'll sort it out.`),
      p(`<strong>Bring clean socks.</strong> ${esc(SOCKS)}`),
      rule,
      small(`${esc(POLICY_TEXT)} <a href="${POLICY}" style="color:${BLUE};">Read the full policy</a>.`),
      p(`See you soon,<br>The StretchFLEX team`, "margin:6px 0 0;"),
    ].join("\n"),
    why: WHY_CLIENT,
  });
  const text = [
    "Your session has a new time.",
    "",
    `Now: ${t.day}, ${t.time} (Perth time)`,
    `Was: ${w.day}, ${w.time}`,
    sessionLine(a, c.therapist),
    "",
    `Where: ${PLACE}`,
    `Directions: ${MAP}`,
    ...refText(a, c),
    "",
    manage(a) ? `Reschedule or cancel: ${manage(a)}` : "",
    changeLine(a, c.nowMs),
    `If you didn't ask for this change, call us on ${PHONE.label}.`,
    "",
    `Bring clean socks. ${SOCKS}`,
    "",
    `${POLICY_TEXT} ${POLICY}`,
    "",
    "See you soon,",
    "The StretchFLEX team",
  ];
  return { subject: `New time: ${name}, ${t.short} at ${t.time}`, text: tidy(text), html, attachments: [icsFile(a, c.therapist, c.sequence ?? 1)] };
}

export function clientCancelled(a: Appt, c: Ctx): Mail {
  const t = parts(a.datetime);
  const name = sessionName(a);
  const html = page({
    title: "Your booking is cancelled",
    preheader: "Want another time? You can book online in a minute.",
    hero: hero({ tone: "navy", heading: "Your booking is cancelled.", line: `${name} on ${t.day} at ${t.time}${c.therapist ? `, with ${c.therapist}` : ""}.` }),
    body: [
      p(`If you didn't cancel this, call us on <a href="${PHONE.href}" style="color:${BLUE};font-weight:700;">${PHONE.label}</a> and we'll sort it out.`),
      p(`Refunds follow our cancellation policy. ${esc(POLICY_TEXT.replace(/^Our cancellation policy: /, "In short: "))} <a href="${POLICY}" style="color:${BLUE};">Read the full policy</a>.`),
      rows([refRow(a, c)]),
      buttons([[BOOK, "Book another time"]]),
      small("Added it to your calendar? Open the calendar file attached to cancel it there too."),
      p(`We hope to see you soon,<br>The StretchFLEX team`, "margin:10px 0 0;"),
    ].join("\n"),
    why: WHY_CLIENT,
  });
  const text = [
    "Your booking is cancelled.",
    "",
    `${name} on ${t.day} at ${t.time}${c.therapist ? `, with ${c.therapist}` : ""}.`,
    ...refText(a, c),
    "",
    `If you didn't cancel this, call us on ${PHONE.label}.`,
    `Refunds follow our cancellation policy: ${POLICY}`,
    "",
    `Book another time: ${BOOK}`,
    "Added it to your calendar? Open the calendar file attached to cancel it there too.",
    "",
    "We hope to see you soon,",
    "The StretchFLEX team",
  ];
  return { subject: `Cancelled: ${name}, ${t.short} at ${t.time}`, text: tidy(text), html, attachments: [icsFile(a, c.therapist, (c.sequence ?? 0) + 1, true)] };
}

export function clientReminder(a: Appt, c: Ctx): Mail {
  const first = clean(a.firstName, 40);
  const t = parts(a.datetime);
  const name = sessionName(a);
  const rel = relative(a.datetime, c.nowMs);
  const html = page({
    title: `See you ${rel}`,
    preheader: "Bring a clean pair of socks. Directions inside.",
    hero: hero({ heading: first ? `See you ${rel}, ${first}.` : `See you ${rel}.`, day: t.day, time: t.time, line: sessionLine(a, c.therapist) }),
    body: [
      panel("Bring clean socks", SOCKS),
      rows([["Where", PLACE, MAP], refRow(a, c)]),
      p(`<strong>Getting there.</strong> ${esc(FIND)}`),
      buttons([[MAP, "Get directions"], [manage(a), "Reschedule or cancel"]]),
      small(esc(changeLine(a, c.nowMs))),
      askBlock(a, c),
      isLight(a) ? small(`${esc(WEAR_LIGHT)} ${esc(LIGHT_NOTE)}`) : "",
      p(`See you soon,<br>The StretchFLEX team`, "margin:10px 0 0;"),
    ].join("\n"),
    why: WHY_CLIENT,
  });
  const text = [
    first ? `See you ${rel}, ${first}.` : `See you ${rel}.`,
    "",
    `${t.day}, ${t.time} (Perth time)`,
    sessionLine(a, c.therapist),
    "",
    `Bring clean socks. ${SOCKS}`,
    "",
    `Where: ${PLACE}`,
    `Getting there: ${FIND}`,
    `Directions: ${MAP}`,
    ...refText(a, c),
    "",
    manage(a) ? `Reschedule or cancel: ${manage(a)}` : "",
    changeLine(a, c.nowMs),
    "",
    askText(a, c),
    "",
    "See you soon,",
    "The StretchFLEX team",
  ];
  const when2 = rel === "today" || rel === "tomorrow" ? rel[0].toUpperCase() + rel.slice(1) : t.short;
  return { subject: `${when2} at ${t.time}: ${name}`, text: tidy(text), html };
}

/** Google's "write a review" page for the studio (its place, as the site's reviews link has it). */
export const REVIEW_URL = "https://search.google.com/local/writereview?placeid=ChIJeVqjE9GlMioRGoEGr-Y4_WI";

/**
 * After a session: thanks, their next session or a way to book one, and a Google review. It promotes
 * the studio, so it carries an unsubscribe link (Spam Act 2003). Who gets it, and when: followUps in ./notify.ts.
 */
export function clientFollowUp(a: Appt, c: Ctx, o: { next?: Appt; unsubscribe: string }): Mail {
  const first = clean(a.firstName, 40);
  const t = parts(a.datetime);
  const name = sessionName(a);
  const n = o.next ? parts(o.next.datetime) : null;
  const nextLine = o.next && n ? `${sessionName(o.next)}, ${n.day} at ${n.time}` : "";
  const html = page({
    title: "Thanks for coming in",
    preheader: n ? `See you ${n.day} at ${n.time}.` : "Booking your next session takes about a minute.",
    hero: hero({ heading: first ? `Thanks for coming in, ${first}.` : "Thanks for coming in.", line: `${name} on ${t.day}${c.therapist ? `, with ${c.therapist}` : ""}.` }),
    body: [
      p("We hope you enjoyed your session."),
      nextLine ? rows([["Your next session", nextLine]]) : p("When you're ready for the next one, booking online takes about a minute."),
      nextLine ? "" : buttons([[BOOK, "Book your next session"]]),
      p("Got a minute? A Google review helps other people in Perth find us."),
      buttons([[REVIEW_URL, "Leave a Google review"]]),
      p(`Thanks again,<br>The StretchFLEX team`, "margin:10px 0 0;"),
    ].join("\n"),
    why: "You're receiving this because you had a session at StretchFLEX.",
    unsubscribe: o.unsubscribe,
  });
  const text = [
    first ? `Thanks for coming in, ${first}.` : "Thanks for coming in.",
    "",
    `${name} on ${t.day}${c.therapist ? `, with ${c.therapist}` : ""}.`,
    "We hope you enjoyed your session.",
    "",
    nextLine ? `Your next session: ${nextLine}.` : `Book your next session: ${BOOK}`,
    "",
    `Got a minute? A Google review helps other people in Perth find us: ${REVIEW_URL}`,
    "",
    "Thanks again,",
    "The StretchFLEX team",
    "",
    `Unsubscribe from these emails: ${o.unsubscribe}`,
  ];
  return { subject: first ? `Thanks for coming in, ${first}` : "Thanks for coming in", text: tidy(text), html };
}

/** The page the unsubscribe link opens: a button to confirm (so a mail scanner opening the link changes nothing), then done. */
export function unsubscribePage(state: "ok" | "done" | "bad", query: string): string {
  const body =
    state === "bad"
      ? p(`This link doesn't work. To stop our emails, reply to any of them or call us on <a href="${PHONE.href}" style="color:${BLUE};">${PHONE.label}</a>.`)
      : state === "done"
        ? p("Done. You won't get follow-up emails from us again.") + small("Emails about sessions you book (confirmations, changes and reminders) still come, as they're about your bookings.")
        : p("Stop follow-up emails from StretchFLEX?") +
          small("Emails about sessions you book (confirmations, changes and reminders) still come.") +
          `<form method="post" action="?${esc(query)}" style="margin:18px 0 0;"><button type="submit" style="font-family:${SANS};font-size:15px;font-weight:700;color:#ffffff;background:${BLUE};border:0;border-radius:999px;padding:12px 24px;cursor:pointer;">Unsubscribe</button></form>`;
  return page({ title: "Unsubscribe", preheader: "", body, why: "" });
}

/* ─────────────── To the studio ─────────────── */

const WHY_STUDIO = "Sent by the StretchFLEX booking system to the studio.";
const madeByText = (by: Maker) => (by === "website" ? "On the website" : by === "studio" ? "By the studio, in Acuity" : "Online, by the client");

/** The client's answers from "Before your session" (and the therapist and light forms). */
function answers(a: Appt): Row[] {
  return (a.forms ?? [])
    .flatMap((f) => f.values ?? [])
    .filter((v) => clean(v.value, 400))
    .map((v) => [clean(v.name, 120).replace(/\s*\(.*$/, "") || "Answer", clean(v.value, 400)] as Row);
}

/** Questions and answers, each answer under its question (long questions don't fit a label column). */
function qa(list: Row[]) {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 20px;">
${list
  .map(
    ([q, v], i) => `<tr><td style="padding:10px 0;font-family:${SANS};${i ? `border-top:1px solid ${RULE};` : ""}">
<div style="font-size:13px;line-height:19px;color:${SOFT};">${esc(q)}</div><div style="padding-top:2px;font-size:15px;line-height:21px;font-weight:600;color:${NAVY};">${esc(v)}</div></td></tr>`,
  )
  .join("\n")}
</table>`;
}

/** The studio's facts in reading order: who, how to reach them, what, when, with whom, then the rest. */
function studioRows(a: Appt, c: Ctx, at: Row, extra: Row[]): Row[] {
  const cal = clean(a.calendar, 60);
  const byAcuity = /^(Biljana|Ray)$/.test(cal);
  const calNote = cal && cal !== c.therapist
    ? c.therapist ? `${cal} (should be ${c.therapist})` : byAcuity ? `${cal} (Acuity chose this calendar: please confirm the therapist with the client)` : `${cal} (no therapist yet)`
    : "";
  const phone = clean(a.phone, 30);
  const email = clean(a.email, 120);
  return [
    ["Client", clean(fullName(a), 80) || "(no name)"],
    ["Phone", phone || "(not given)", phone ? `tel:${phone.replace(/[^\d+]/g, "")}` : undefined],
    ["Email", email || "(not given)", email ? `mailto:${email}` : undefined],
    ["Session", `${sessionName(a)}, ${length(a)}`],
    at,
    ["Therapist", c.therapist || (isStretch(a) ? "Not known yet (no gender answer)" : "")],
    ["Calendar", calNote],
    ...extra,
  ];
}

function studioPage(title: string, heading: string, intro: string, list: Row[], a: Appt | null, after: string[]) {
  const ans = a ? answers(a) : [];
  const html = page({
    title,
    preheader: intro,
    body: [
      `<div class="h1" style="font-family:${DISPLAY};font-size:30px;line-height:34px;color:${NAVY};padding:6px 0 10px;">${esc(heading)}</div>`,
      p(esc(intro)),
      rows(list),
      ans.length ? h2("Before your session") + qa(ans) : "",
      ...after.map((x) => small(esc(x))),
    ].join("\n"),
    why: WHY_STUDIO,
  });
  const text = tidy([heading, "", intro, "", ...list.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`), ...(ans.length ? ["", "Before your session", ...ans.map(([k, v]) => `${k}: ${v}`)] : []), "", ...after]);
  return { html, text };
}

export function studioNew(a: Appt, c: Ctx): Mail {
  const who = clean(fullName(a), 80) || `booking ${a.id}`;
  const t = parts(a.datetime);
  const name = sessionName(a);
  const list = studioRows(a, c, ["When", `${t.day}, ${t.time}`], [
    ["Paid", paidLine(a) || `Not paid yet${money(a.price) ? ` (${money(a.price)})` : ""}`],
    ["First visit", firstVisit(a) ? "Yes" : ""],
    ["Booked", madeByText(c.by)],
    ["Acuity booking", String(a.id)],
  ]);
  const unanswered = c.by !== "studio" && ASKING_TYPES.includes(Number(a.appointmentTypeID)) && !answer(a, FIELDS.health);
  const page2 = studioPage("New booking", "New booking", `${who} booked ${name} for ${t.day} at ${t.time}.`, list, a, [
    ...(unanswered ? ["Not answered online yet: the health and focus questions. If they answer them online, the answers come to you in another email; if not, please ask them at the session."] : []),
    "It's in Acuity already. Reply to this email to write to the client.",
  ]);
  return { subject: `New booking: ${who}, ${name}, ${t.short} at ${t.time}`, ...page2 };
}

/** The answers to the questions, given online after the studio's "new booking" email went. */
export function studioAnswers(a: Appt, c: Ctx): Mail {
  const who = clean(fullName(a), 80) || `booking ${a.id}`;
  const t = parts(a.datetime);
  const name = sessionName(a);
  const list = studioRows(a, c, ["When", `${t.day}, ${t.time}`], [
    ["First visit", firstVisit(a) ? "Yes" : ""],
    ["Acuity booking", String(a.id)],
  ]);
  const page2 = studioPage("Answers before the session", "Answers before the session", `${who} answered the questions for ${name} on ${t.day} at ${t.time}.`, list, a, [
    "They're on the booking in Acuity too. Reply to this email to write to the client.",
  ]);
  return { subject: `Answers: ${who}, ${name}, ${t.short} at ${t.time}`, ...page2 };
}

export function studioRescheduled(a: Appt, was: { datetime: string; calendar: string }, c: Ctx): Mail {
  const who = clean(fullName(a), 80) || `booking ${a.id}`;
  const t = parts(a.datetime);
  const w = parts(was.datetime);
  const name = sessionName(a);
  const list = studioRows(a, c, ["Now", `${t.day}, ${t.time}`], [
    ["Was", `${w.day}, ${w.time}${was.calendar ? `, ${clean(was.calendar, 60)}` : ""}`],
    ["Acuity booking", String(a.id)],
  ]);
  const page2 = studioPage("Booking rescheduled", "Booking rescheduled", `${who} moved ${name} to ${t.day} at ${t.time}.`, list, null, ["If you made this change in Acuity yourself, there's nothing to do."]);
  return { subject: `Rescheduled: ${who}, ${name}, now ${t.short} at ${t.time}`, ...page2 };
}

export function studioCancelled(a: Appt, c: Ctx): Mail {
  const who = clean(fullName(a), 80) || `booking ${a.id}`;
  const t = parts(a.datetime);
  const name = sessionName(a);
  const hours = (when(a.datetime) - c.nowMs) / 3_600_000;
  const notice = Number.isFinite(hours) ? (hours <= 0 ? "After the session started" : `About ${Math.round(hours)} hours before the session`) : "";
  const paid = money(a.amountPaid);
  const list = studioRows(a, c, ["Was booked for", `${t.day}, ${t.time}`], [
    ["Paid", paid || (a.certificate ? `Code ${clean(a.certificate, 40)}` : "Nothing paid")],
    ["Cancelled", notice],
    ["Refund policy", Number.isFinite(hours) ? refundRule(hours) : ""],
    ["Acuity booking", String(a.id)],
  ]);
  const intro = c.early
    ? `${who} booked ${name} for ${t.day} at ${t.time} and cancelled it within minutes, before its New booking email went to you. The time is free again in Acuity.`
    : `${who} cancelled ${name} on ${t.day} at ${t.time}. The time is free again in Acuity.`;
  const page2 = studioPage("Booking cancelled", "Booking cancelled", intro, list, null, [
    paid ? "If a refund is due, give it in Square." : "",
    "If you cancelled it in Acuity yourself, there's nothing to do.",
  ].filter(Boolean));
  return { subject: `Cancelled: ${who}, ${name}, ${t.short} at ${t.time}`, ...page2 };
}

/** An order in Acuity's own checkout: a package, membership or gift certificate. */
export type Order = { id: number; title?: string; total?: string; status?: string; time?: string; firstName?: string; lastName?: string; email?: string; phone?: string };

export function studioSale(o: Order): Mail {
  const who = clean(fullName(o), 80) || `order ${o.id}`;
  const what = clean(o.title, 100) || "A purchase";
  const phone = clean(o.phone, 30);
  const email = clean(o.email, 120);
  const list: Row[] = [
    ["Bought", what],
    ["Total", money(o.total)],
    ["Buyer", who],
    ["Phone", phone, phone ? `tel:${phone.replace(/[^\d+]/g, "")}` : undefined],
    ["Email", email, email ? `mailto:${email}` : undefined],
    ["Status", clean(o.status, 30)],
    ["Acuity order", String(o.id)],
  ];
  const page2 = studioPage("New sale", "New sale", `${who} bought ${what} from the StretchFLEX shop in Acuity.`, list, null, ["Reply to this email to write to the buyer."]);
  return { subject: `New sale: ${what}, ${who}${money(o.total) ? `, ${money(o.total)}` : ""}`, ...page2 };
}

/* ─────────────── The studio's reminder: tomorrow's sessions ─────────────── */

/** One of tomorrow's sessions, with the therapist the system knows (from the gender answer), if any. */
export type TomorrowItem = { a: Appt; therapist: string };

/** The day-before reminder for the studio: every session tomorrow in time order, in one email. */
export function studioTomorrow(list: TomorrowItem[]): Mail {
  const day = list.length ? parts(list[0].a.datetime).day : "";
  const count = `${list.length} session${list.length === 1 ? "" : "s"}`;
  const items = list.map(({ a, therapist }) => {
    const cal = clean(a.calendar, 60);
    const withWho = therapist ? `with ${therapist}` : /^(Biljana|Ray)$/.test(cal) ? `on ${cal}'s calendar` : isStretch(a) ? "therapist not set yet" : "";
    const paid = paidLine(a);
    return {
      time: parts(a.datetime).time,
      who: clean(fullName(a), 80) || `booking ${a.id}`,
      what: [`${sessionName(a)}, ${length(a)}`, withWho].filter(Boolean).join(", "),
      phone: clean(a.phone, 30),
      notes: [firstVisit(a) ? "First visit" : "", paid ? "" : `Not paid yet${money(a.price) ? ` (${money(a.price)})` : ""}`].filter(Boolean).join(". "),
    };
  });
  const cell = `font-family:${SANS};border-top:1px solid ${RULE};`;
  const table = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 20px;">
${items
  .map(
    (s) => `<tr><td class="lab" valign="top" style="padding:12px 14px 12px 0;width:88px;${cell}font-size:15px;line-height:21px;font-weight:700;color:${NAVY};">${esc(s.time)}</td>
<td valign="top" style="padding:12px 0;${cell}font-size:15px;line-height:21px;color:${NAVY};"><div style="font-weight:700;">${esc(s.who)}</div><div>${esc(s.what)}</div>${
      s.phone ? `<div><a href="${esc(`tel:${s.phone.replace(/[^\d+]/g, "")}`)}" style="color:${BLUE};text-decoration:none;font-weight:600;">${esc(s.phone)}</a></div>` : ""
    }${s.notes ? `<div style="font-size:13px;line-height:19px;color:${SOFT};">${esc(s.notes)}</div>` : ""}</td></tr>`,
  )
  .join("\n")}
</table>`;
  const intro = `${count} booked for tomorrow, ${day}.`;
  const after = "Bookings made from now on still come to you as their own New booking email. Acuity has the full calendar.";
  const html = page({
    title: "Sessions tomorrow",
    preheader: intro,
    body: [`<div class="h1" style="font-family:${DISPLAY};font-size:30px;line-height:34px;color:${NAVY};padding:6px 0 10px;">Sessions tomorrow</div>`, p(esc(intro)), table, small(esc(after))].join("\n"),
    why: WHY_STUDIO,
  });
  const text = tidy(["Sessions tomorrow", "", intro, "", ...items.flatMap((s) => [`${s.time}  ${s.who}`, `  ${s.what}`, ...(s.phone ? [`  ${s.phone}`] : []), ...(s.notes ? [`  ${s.notes}`] : []), ""]), after]);
  return { subject: `Sessions tomorrow, ${day}: ${count}`, text, html };
}

/* ─────────────── The daily summary (Basecase, and the studio once live) ─────────────── */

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
    ...r.emails.problems.map((x) => `  ${x}`),
    "",
    `Today's sessions: ${r.today.length || "none"}`,
    ...r.today.map((t) => `  ${t.at}  ${t.line}`),
    "",
    `Acuity webhooks: ${r.webhooks}`,
  ];
  const list = (items: { at: string; line: string }[]) => (items.length ? rows(items.map((e) => [e.at, e.line] as Row)) : small("None."));
  const html = page({
    title: "Daily summary",
    preheader: `${r.events.length} booking change${r.events.length === 1 ? "" : "s"}, ${r.emails.problems.length} email problem${r.emails.problems.length === 1 ? "" : "s"}.`,
    body: [
      `<div class="h1" style="font-family:${DISPLAY};font-size:30px;line-height:34px;color:${NAVY};padding:6px 0 10px;">Daily summary</div>`,
      p(esc(`For ${r.day}.`)),
      h2("Bookings and changes"),
      list(r.events),
      h2("Emails"),
      p(esc(`${r.emails.sent} sent, ${r.emails.delivered} confirmed delivered.`)),
      r.emails.problems.length ? rows(r.emails.problems.map((x) => ["Problem", x] as Row)) : small("No problems."),
      h2("Today's sessions"),
      list(r.today),
      h2("Acuity webhooks"),
      p(esc(r.webhooks)),
    ].join("\n"),
    why: "Sent every morning by the StretchFLEX booking system.",
  });
  const flag = r.emails.problems.length || !/^all on/.test(r.webhooks) ? " (needs a look)" : "";
  return { subject: `StretchFLEX daily summary, ${r.day}${flag}`, text: lines.join("\n"), html };
}

/** Joins text lines, dropping empty ones that come from parts left out (never two blank lines in a row). */
function tidy(lines: string[]) {
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

/**
 * Marks an email as a test, while the system runs in test mode (a subject prefix is set): a bold red
 * bar at the top of the design and a line at the top of the text. Real emails never carry it.
 */
export function testMark<M extends { html: string; text: string }>(m: M): M {
  const say = "TEST EMAIL: not a real booking. Sent by the new StretchFLEX email system while it is tested.";
  const bar =
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${RED};"><tr>` +
    `<td style="padding:14px 16px;text-align:center;font:700 17px/1.35 Arial,Helvetica,sans-serif;color:#ffffff;">${say}</td></tr></table>`;
  const html = /<body[^>]*>/i.test(m.html) ? m.html.replace(/<body[^>]*>/i, (b) => b + bar) : bar + m.html;
  return { ...m, html, text: `*** ${say} ***\n\n${m.text}` };
}
