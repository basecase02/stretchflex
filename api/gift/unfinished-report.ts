// The numbers behind the studio's page of unfinished bookings
// (./unfinished-page.ts): who to contact, where each visit stopped, and the
// spreadsheet. No HTML here (./unfinished-view.ts).
import { BOOKABLE } from "../../src/content/site";
import type { Unfinished } from "./services";

/** Someone who did something this recently may still be booking. */
const QUIET_MINUTES = 30;
export const DAYS = [7, 30, 90, 365];
const EMAIL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i;

/**
 * Whether the booking page asks name, phone and email itself, before Acuity
 * (DETAILS_FIRST in src/components/booking-embed.tsx). Off since 21 December
 * 2026, at the studio's request: clients type them once, in Acuity, which
 * keeps nothing until they pay. So visits are still counted, step by step,
 * but they have no names to contact.
 */
export const ASKS_DETAILS = false;

/**
 * The steps of a booking, numbered as VISIT_STEP (src/lib/booking-visit.ts):
 * on the website, then two in Acuity, by the names Acuity gives them.
 */
const ALL_STEPS = [
  { step: 1, name: "Choosing a time", where: "Your website" },
  { step: 2, name: "Typing their details", where: "Your website" },
  { step: 3, name: "Your Information", where: "Acuity" },
  { step: 4, name: "Payment", where: "Acuity" },
] as const;
/** The steps shown: "Typing their details" only while the site asks them. */
export const STEPS = ALL_STEPS.filter((s) => ASKS_DETAILS || s.step !== 2);
export const stepOf = (r: Unfinished) => ALL_STEPS.find((s) => s.step === (r.step ?? 1)) ?? ALL_STEPS[0];

export const TABS = { contact: "To contact", contacted: "Contacted", later: "Booked since", nameless: "Name only" } as const;
export type Tab = keyof typeof TABS;
export const SORTS = { last: "Last seen", name: "Name", email: "Contact", booking: "Booking", step: "Left at" } as const;
export type Sort = keyof typeof SORTS;
export type Ask = { days: number; tab: Tab; step: number; session: string; q: string; sort: Sort; dir: "up" | "down" };
/** Which way round a column starts: the newest, and those who got furthest, first. */
export const START: Record<Sort, Ask["dir"]> = { last: "down", step: "down", name: "up", email: "up", booking: "up" };

export function readAsk(q: URLSearchParams): Ask {
  const sort = (Object.keys(SORTS) as Sort[]).find((s) => s === q.get("sort")) ?? "last";
  const dir = q.get("dir");
  return {
    days: DAYS.find((d) => d === Number(q.get("days"))) ?? 30,
    tab: (Object.keys(TABS) as Tab[]).find((t) => t === q.get("tab")) ?? "contact",
    step: STEPS.find((s) => s.step === Number(q.get("step")))?.step ?? 0,
    session: BOOKABLE.find((s) => s.id === q.get("session"))?.id ?? "",
    q: (q.get("q") ?? "").trim().slice(0, 80),
    sort,
    dir: dir === "up" || dir === "down" ? dir : START[sort],
  };
}
/** The page's address for a view of it; what is as usual is left out. */
export function linkTo(a: Ask, change: Partial<Ask> = {}) {
  const v = { ...a, ...change };
  const q = new URLSearchParams({ days: String(v.days) });
  if (v.tab !== "contact") q.set("tab", v.tab);
  if (v.step) q.set("step", String(v.step));
  if (v.session) q.set("session", v.session);
  if (v.q) q.set("q", v.q);
  if (v.sort !== "last" || v.dir !== "down") (q.set("sort", v.sort), q.set("dir", v.dir));
  return `?${q}`;
}

export const sessionOf = (r: Unfinished) => BOOKABLE.find((s) => s.id === r.session);
export const nameOf = (r: Unfinished) => `${r.firstName ?? ""} ${r.lastName ?? ""}`.trim();
export const isEmail = (email = "") => EMAIL.test(email);
export const digits = (phone = "") => phone.replace(/\D/g, "").replace(/^(0011)?61/, "0");
const canReach = (r: Unfinished) => isEmail(r.email) || digits(r.phone).length >= 8;
type Reach = { email?: string; phone?: string };
const samePerson = (a: Reach, b: Reach) =>
  Boolean((a.email && a.email.toLowerCase() === b.email?.toLowerCase()) || (digits(a.phone).length >= 8 && digits(a.phone) === digits(b.phone)));

/** A booking in Acuity, however it was made (online, by phone, by the studio). */
export type Appointment = { email?: string; phone?: string; datetimeCreated?: string };
export type Person = Unfinished & { tab: Tab };

/**
 * People: someone who comes back (another day, another device) has several
 * visits, and only the latest counts; not listed at all once a later visit was
 * booked online. Someone Acuity has a newer booking for, made any other way, is
 * under "Booked since". Counts: every visit, since most people who leave never
 * give a name.
 */
export function studioReport(all: Unfinished[], now: number, days: number, appointments: Appointment[] = []) {
  const since = now - days * 864e5;
  const rows = all.filter((r) => Number(r.expires) * 1000 > now).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const quiet = (r: Unfinished) => now - Date.parse(r.updatedAt) >= QUIET_MINUTES * 60_000;
  const bookedSince = (r: Unfinished) =>
    appointments.some((a) => samePerson(a, r) && Date.parse(a.datetimeCreated ?? "") >= Date.parse(r.updatedAt) - 60 * 60_000);

  const people: Person[] = [];
  const seen: Unfinished[] = [];
  for (const r of rows) {
    const known = seen.some((s) => samePerson(s, r));
    seen.push(r);
    if (known || r.booked || !quiet(r) || Date.parse(r.updatedAt) < since || !(nameOf(r) || r.phone || r.email)) continue;
    const tab: Tab = !canReach(r) ? "nameless" : bookedSince(r) ? "later" : r.contacted && r.contacted >= r.updatedAt ? "contacted" : "contact";
    people.push({ ...r, tab });
  }

  const visits = rows.filter((r) => Date.parse(r.updatedAt) >= since && (r.booked || quiet(r)));
  const booked = visits.filter((r) => r.booked).length;
  const reached = STEPS.map(({ step }) => visits.filter((r) => r.booked || (r.step ?? 0) >= step).length);
  const left = reached.map((n, i) => n - (reached[i + 1] ?? booked));
  const group = (of: (r: Unfinished) => string) =>
    [...new Set(visits.map(of))].filter(Boolean).map((name) => {
      const mine = visits.filter((r) => of(r) === name);
      return { name, visits: mine.length, booked: mine.filter((r) => r.booked).length };
    }).sort((a, b) => b.visits - a.visits);

  // Over time: a column a day, or a week for the longer ranges.
  const span = days > 30 ? 7 : 1;
  const columns = Array.from({ length: Math.ceil(days / span) }, (_, i) => ({ from: now - (i + 1) * span * 864e5, to: now - i * span * 864e5, visits: 0, booked: 0 })).reverse();
  for (const r of visits) {
    const column = columns[columns.length - 1 - Math.floor((now - Date.parse(r.updatedAt)) / (span * 864e5))];
    if (column) (column.visits++, r.booked && column.booked++);
  }

  return {
    people, visits: visits.length, booked, reached, left, columns, span,
    count: (tab: Tab) => people.filter((p) => p.tab === tab).length,
    worth: people.filter((p) => p.tab === "contact").reduce((sum, r) => sum + (sessionOf(r)?.price ?? 0), 0),
    sessions: group((r) => sessionOf(r)?.name ?? ""),
    devices: group((r) => (r.device === "phone" ? "Phone" : "Computer")),
  };
}
export type Report = ReturnType<typeof studioReport>;

/** What the search box looks through. */
export const findable = (r: Unfinished) => `${nameOf(r)} ${r.email ?? ""} ${r.phone ?? ""} ${digits(r.phone)} ${sessionOf(r)?.name ?? ""}`.toLowerCase();
/** What a column sorts by; "" goes last either way round. The page's script sorts by the same values. */
export const sortValue: Record<Sort, (r: Unfinished) => string | number> = {
  last: (r) => Date.parse(r.updatedAt), step: (r) => r.step ?? 0, name: (r) => nameOf(r).toLowerCase(),
  email: (r) => (r.email ?? "").toLowerCase(), booking: (r) => `${sessionOf(r)?.name ?? ""} ${r.time}`.trim().toLowerCase(),
};

export const matches = (r: Person, a: Ask) =>
  r.tab === a.tab && (!a.step || (r.step ?? 0) === a.step) && (!a.session || r.session === a.session) &&
  a.q.toLowerCase().split(/\s+/).every((word) => findable(r).includes(word));

export const sortPeople = (people: Person[], a: Ask) =>
  [...people].sort((x, y) => {
    const v = sortValue[a.sort](x), w = sortValue[a.sort](y);
    if ((v === "") !== (w === "")) return v === "" ? 1 : -1;
    return (v < w ? -1 : v > w ? 1 : 0) * (a.dir === "up" ? 1 : -1);
  });

export const perth = (iso: string | number, options: Intl.DateTimeFormatOptions = {}) => {
  const date = new Date(typeof iso === "string" ? iso.replace(/([+-]\d{2})(\d{2})$/, "$1:$2") : iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("en-AU", { timeZone: "Australia/Perth", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", ...options });
};

/** Text a spreadsheet would run as a formula is kept as text (a phone number like +61 4… is fine). */
const cell = (v: string | number) => {
  const s = String(v);
  return `"${(/^[=+\-@\t]/.test(s) && !/^\+[\d ]+$/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

/** The people on the page as it is filtered and sorted, as a CSV file. */
export function spreadsheet(people: Person[], a: Ask) {
  const stamp: Intl.DateTimeFormatOptions = { weekday: undefined, year: "numeric" };
  const lines = [["Name", "Email", "Phone", "Booking", "Price", "Time chosen (Perth)", "Left at", "Where", "Last seen (Perth)", "Status"]];
  for (const p of sortPeople(people.filter((r) => matches(r, a)), a)) {
    const s = sessionOf(p);
    lines.push([nameOf(p), p.email ?? "", p.phone ?? "", s?.name ?? "", String(s?.price ?? ""), p.time ? perth(p.time, stamp) : "", stepOf(p).name, stepOf(p).where, perth(p.updatedAt, stamp), TABS[p.tab]]);
  }
  // The mark at the start tells Excel the file is UTF-8.
  return "\ufeff" + lines.map((l) => l.map(cell).join(",")).join("\r\n");
}
