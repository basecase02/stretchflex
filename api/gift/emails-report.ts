// What the studio's Emails page says about the booking emails (./emails-view.ts): who each was for,
// whether it arrived, why not in plain words, and the spreadsheet. No HTML and no AWS here (./emails-log.ts reads them).
import { cell, digits, isTest, nameOf, perth, type Appointment, type Ask, type MailTab } from "./unfinished-report";

export type MailEvent = { at: string; to: string; status: string; reason?: string };
/** One email as the booking email system keeps it (EmailItem in ../notify/notify.ts), without its HTML. */
export type Mail = {
  pk: string; sk: string; kind: string; audience: string; to: string[]; subject: string; status: string; attempts?: number;
  createdAt: string; sentAt?: string; failedAt?: string; deliveryAt?: string; messageId?: string; lastError?: string;
  delivery?: Record<string, string>; log?: MailEvent[]; again?: string; by?: string; text?: string;
};
/** An email's place in its own link: the two halves of its key. */
export const mailId = (m: { pk: string; sk: string }) => Buffer.from(`${m.pk}\n${m.sk}`).toString("base64url");
export function readMailId(id: string): { pk: string; sk: string } | null {
  const [pk = "", sk = "", more] = Buffer.from(id.slice(0, 600), "base64url").toString("utf8").split("\n");
  return more === undefined && /^(appt|order|tomorrow)#[\w:.-]+$/.test(pk) && /^email#[\w#:.+-]+$/.test(sk) ? { pk, sk } : null;
}

/* ───────────────────────────── in words ───────────────────────────── */

export const KINDS: Record<string, string> = {
  new: "Booking confirmation", rescheduled: "New time", cancelled: "Cancellation", reminder: "Reminder, the day before", "reminder-today": "Reminder, on the day",
  followup: "Thank-you", answers: "Answers to the questions", sale: "Online sale", tomorrow: "Tomorrow’s sessions",
};
export const kindOf = (m: Pick<Mail, "kind">) => KINDS[m.kind] ?? "Email";

/** Delivered, not delivered, or not known yet. Marked as spam means it arrived. */
export const groupOf = (m: Pick<Mail, "status">): Exclude<MailTab, "all"> =>
  m.status === "delivered" || m.status === "complaint" ? "ok" : ["due", "sending", "sent"].includes(m.status) ? "wait" : "bad";
export const resultOf = (m: Pick<Mail, "status">) => {
  const g = groupOf(m);
  return m.status === "complaint" ? "Marked as spam" : g === "ok" ? "Delivered" : g === "wait" ? (m.status === "sent" ? "Sent, no answer yet" : "Sending") : "Not delivered";
};

/** The last report that wasn't good news, from the address the email was for. */
const lastBad = (m: Mail) => [...(m.log ?? [])].reverse().find((e) => e.status !== "delivered" && m.to.some((t) => t.trim().toLowerCase() === e.to));
/** What the mail companies said, word for word. */
export const rawReason = (m: Mail) => lastBad(m)?.reason ?? (["failed", "given-up"].includes(m.status) ? (m.lastError ?? "") : "");

/** Amazon keeps a list of addresses that refused an email for good, and sends them nothing more. */
export const isBlocked = (m: Mail) => /suppress/i.test(rawReason(m));
/** Why an email didn't arrive, in plain words. "" when there is nothing to say. */
export function whyOf(m: Mail): string {
  if (m.status === "complaint") return "It arrived, but they marked it as spam.";
  if (groupOf(m) === "wait") return lastBad(m)?.status === "delayed" ? "Their mail company is slow to take it. It is being tried again." : "";
  if (groupOf(m) === "ok") return "";
  if (m.status === "failed") return "It couldn’t be sent just now. It is being tried again.";
  if (m.status === "given-up") return "It couldn’t be sent, after several tries.";
  const raw = rawReason(m);
  if (!raw) return "Their mail company refused it. The reason wasn’t being saved yet when this was sent.";
  if (isBlocked(m)) return "Blocked: this address refused an email before, so nothing more is sent to it.";
  if (/mailbox ?full|over ?quota|out of storage|insufficient (system )?storage|[45]\.2\.2/i.test(raw)) return "Their mailbox is full.";
  if (/noemail|[45]\.1\.(1|10)\b|no such user|user unknown|unknown user|does ?n[o’']?t exist|not exist|invalid recipient|recipient (address )?rejected|mailbox (not found|unavailable)/i.test(raw)) return "This address doesn’t exist. Check the spelling with them.";
  if (/[45]\.1\.2\b|nxdomain|domain (not found|does)|no mx|host (not found|unknown)|5\.4\.(1|4)\b/i.test(raw)) return "The part after the @ doesn’t exist or takes no email. Check the spelling with them.";
  if (/disabled|inactive|[45]\.2\.1\b/i.test(raw)) return "Their mailbox is switched off.";
  if (/contentrejected|spam|blocked|policy|reputation|blacklist|blocklist|[45]\.7\.\d/i.test(raw)) return "Their mail company blocked it, as it does with spam.";
  if (/messagetoolarge|too large/i.test(raw)) return "It was too big for their mailbox.";
  return m.status === "bounced" ? "Their mail company refused it." : "Their mail company didn’t take it this time.";
}

/* ───────────────────────────── the page's numbers ───────────────────────────── */

export type MailRow = Mail & { name: string; session: string; time: string; phone: string; appointment: string; cancelled: boolean; resent?: Mail; group: Exclude<MailTab, "all"> };
/** The name in the studio's own subject lines ("New booking: Jo Client, The Revive Stretch, …"), for when Acuity can't say. */
const nameIn = (subject: string) => /^[^:]{3,40}: ([^,]{2,60}),/.exec(subject)?.[1].trim() ?? "";
export const appointmentOf = (pk: string) => (pk.startsWith("appt#") ? pk.slice(5) : "");

/** The emails to clients and the studio, each with its booking's client and session; tests and our own daily summary left out. */
export function mailRows(mails: Mail[], appointments: Appointment[], tests = false): MailRow[] {
  const byId = new Map(appointments.map((a) => [String(a.id), a]));
  const named = new Map<string, string>();
  for (const m of mails) if (m.audience === "studio" && appointmentOf(m.pk) && nameIn(m.subject)) named.set(m.pk, nameIn(m.subject));
  const again = new Map<string, Mail>();
  // Newest first, so the first one found is the last one sent. One sent again by way of another still counts for the first.
  for (const m of mails) if (m.again) for (const sk of [m.again, m.again.split("#again#")[0]]) if (!again.has(`${m.pk}\n${sk}`)) again.set(`${m.pk}\n${sk}`, m);
  return mails
    .filter((m) => m.audience !== "ops")
    .map((m): MailRow => {
      const id = appointmentOf(m.pk), a = byId.get(id);
      return {
        ...m, name: (a && nameOf(a)) || named.get(m.pk) || (m.kind === "sale" ? nameIn(m.subject) : ""), session: a?.type ?? "", time: a?.datetime ?? "", phone: a?.phone ?? "", appointment: id, cancelled: Boolean(a?.canceled),
        resent: again.get(`${m.pk}\n${m.sk}`), group: groupOf(m),
      };
    })
    .filter((m) => tests || (!isTest({ firstName: m.name, email: byId.get(m.appointment)?.email }) && !(m.audience === "client" && m.to.every((t) => isTest({ email: t }) || /@simulator\.amazonses\.com$/i.test(t)))));
}
/** Didn't arrive, and hasn't since. */
export const unsolved = (m: MailRow) => m.group === "bad" && (!m.resent || groupOf(m.resent) !== "ok");
export const findMail = (m: MailRow) => `${m.name} ${m.to.join(" ")} ${m.phone} ${digits(m.phone)} ${m.session} ${kindOf(m)} ${m.subject} ${m.appointment} ${resultOf(m)} ${whyOf(m)} ${rawReason(m)}`.toLowerCase();
/** Whether the page's search and filters leave it in, whichever tab it is under. */
export const mailFits = (m: MailRow, a: Ask) => (a.to === "all" || m.audience === a.to) && (!a.kind || m.kind === a.kind) && a.q.toLowerCase().split(/\s+/).every((w) => findMail(m).includes(w));
export const mailMatches = (m: MailRow, a: Ask) => (a.mail === "all" || m.group === a.mail) && mailFits(m, a);

/** The emails as the page shows them, as a CSV file. */
export function mailsSheet(rows: MailRow[], a: Ask) {
  const stamp = (iso?: string) => (iso ? perth(iso, { weekday: undefined, year: "numeric" }) : "");
  const lines = [["Name", "Sent to", "Email", "Subject", "Session", "Session time (Perth)", "Result", "Reason", "Mail company’s words", "Sent (Perth)", "Result came (Perth)", "Tries", "Sent again", "Acuity booking"]];
  for (const m of rows.filter((r) => mailMatches(r, a)))
    lines.push([m.name, m.to.join(", "), kindOf(m), m.subject, m.session, m.time ? perth(m.time, { weekday: undefined, year: "numeric" }) : "", resultOf(m), whyOf(m), rawReason(m), stamp(m.sentAt ?? m.createdAt), stamp(m.deliveryAt), String(m.attempts ?? ""), m.resent ? `${stamp(m.resent.createdAt)}: ${resultOf(m.resent)}` : "", m.appointment]);
  return "\ufeff" + lines.map((l) => l.map(cell).join(",")).join("\r\n");
}
