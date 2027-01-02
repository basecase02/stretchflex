// The numbers behind the studio's page of unfinished bookings
// (./unfinished-page.ts): who to contact, where each visit stopped, and the
// spreadsheet. No HTML here (./unfinished-view.ts).
import { BOOKABLE } from "../../src/content/site";
import { isTestTag, tagName, tidyTag } from "../../src/lib/source-tag";
import type { Arrival, Unfinished } from "./services";

/** Someone who did something this recently may still be booking. */
const QUIET_MINUTES = 30;
export const DAYS = [7, 30, 90, 365];
const EMAIL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i;

/**
 * Whether the booking page asks name, phone and email itself, before Acuity
 * (DETAILS_FIRST in src/components/booking-embed.tsx). On again from 23
 * December 2026: Acuity opens with all three filled in, so they are typed once,
 * on the site, and people who stop before paying can be contacted.
 */
export const ASKS_DETAILS = true;

/**
 * The steps of a booking, numbered as VISIT_STEP (src/lib/booking-visit.ts): four on the website,
 * then paying in Acuity. Acuity's "Your information" (the details already filled in, only "Continue
 * to payment") and its card form are one step here: Acuity doesn't say which of the two it shows,
 * and working it out from its height missed the card form for 2 of 7 bookings on 23 December 2026.
 */
const ALL_STEPS = [
  { step: 1, name: "Choosing a session", where: "Your website" },
  { step: 2, name: "Male or female", where: "Your website" },
  { step: 3, name: "Choosing a time", where: "Your website" },
  { step: 4, name: "Typing their details", where: "Your website" },
  { step: 5, name: "Payment", where: "Acuity" },
] as const;
/**
 * Whether the booking page saves the first two steps (the session list, the male-or-female question).
 * Not yet (24 December 2026: the studio kept the live booking page as it is): its visits start at
 * "Choosing a time", which takes in the male-or-female question, so the two aren't shown.
 */
export const TRACKS_START = false;
/** The steps shown: the first two only once the page saves them; "Typing their details" only while the site asks them. */
export const STEPS = ALL_STEPS.filter((s) => (TRACKS_START || s.step > 2) && (ASKS_DETAILS || s.step !== 4));
/** How far a visit got, as VISIT_STEP numbers it now. Rows saved before 24 December 2026 numbered from "time". */
export const stepNumber = (r: Unfinished) => (r.v === 2 ? (r.step ?? 1) : (r.step ?? 1) + 2);
/** The step it is shown at: Acuity's two pages are the one step, Payment. */
export const shownStep = (r: Unfinished) => Math.min(stepNumber(r), 5);
export const stepOf = (r: Unfinished) => ALL_STEPS.find((s) => s.step === shownStep(r)) ?? ALL_STEPS[0];

/** Tests (a name with the word "test", "Basecasetest1" or "Probe", Basecase's own email address, or a test tag on the link): left out of everything. */
export const isTest = (r: { firstName?: string; lastName?: string; email?: string; source?: string; campaign?: string }) =>
  /\b(test|basecasetest\w*|probe)\b/i.test(`${r.firstName ?? ""} ${r.lastName ?? ""}`) || /@basecasetech\.com\.au$/i.test((r.email ?? "").trim()) ||
  Boolean(r.source && isTestTag(r));

export const TABS = { contact: "To contact", contacted: "Contacted", later: "Booked since", nameless: "Name only" } as const;
export type Tab = keyof typeof TABS;
export const SORTS = { last: "Last seen", name: "Name", email: "Contact", booking: "Booking", step: "Left at" } as const;
export type Sort = keyof typeof SORTS;
/** The page shown: the unfinished bookings, the bookings clients made, where visitors came from, or the booking emails (./emails-view.ts). */
export const VIEWS = { unfinished: "Unfinished", bookings: "Bookings", sources: "Sources", emails: "Emails" } as const;
export type View = keyof typeof VIEWS;
/** Whose bookings the Bookings page shows. */
export const WHO = { online: "Booked online", studio: "Booked by the studio", all: "All bookings" } as const;
export type Who = keyof typeof WHO;
/** How a booking was paid for, to filter the Bookings page by ("" for any). */
export const PAY = { paid: "Paid", unpaid: "Not paid yet", code: "Gift or package code", free: "Free" } as const;
export type Pay = keyof typeof PAY;
/** Bookings that still stand, or the cancelled ones, to filter the Bookings page by ("" for both). */
export const STATE = { kept: "Still booked", off: "Cancelled" } as const;
export type State = keyof typeof STATE;
/** The Emails page's tabs, and whose emails it shows. */
export const MAIL = { bad: "Not delivered", ok: "Delivered", wait: "Waiting", all: "All" } as const;
export type MailTab = keyof typeof MAIL;
export const MAIL_TO = { client: "To clients", studio: "To the studio", all: "To everyone" } as const;
export type MailTo = keyof typeof MAIL_TO;
/**
 * `tag`: only visits or bookings that came by links with this tag (?source=…, src/lib/source-tag.ts);
 * NO_TAG for those without one; "" for all.
 */
export type Ask = { view: View; days: number; tab: Tab; step: number; session: string; q: string; sort: Sort; dir: "up" | "down"; who: Who; tag: string; pay: Pay | ""; state: State | ""; mail: MailTab; to: MailTo; kind: string };
export const NO_TAG = "-";
/** Whether a visit or booking came by links with the tag asked for. */
export const tagMatches = (source: string | undefined, tag: string) => !tag || (tag === NO_TAG ? !source : source === tag);
/** Which way round a column starts: the newest, and those who got furthest, first. */
export const START: Record<Sort, Ask["dir"]> = { last: "down", step: "down", name: "up", email: "up", booking: "up" };

export function readAsk(q: URLSearchParams): Ask {
  const sort = (Object.keys(SORTS) as Sort[]).find((s) => s === q.get("sort")) ?? "last";
  const dir = q.get("dir");
  return {
    view: (Object.keys(VIEWS) as View[]).find((v) => v === q.get("view")) ?? "unfinished",
    tag: q.get("tag") === NO_TAG ? NO_TAG : tidyTag(q.get("tag")),
    who: (Object.keys(WHO) as Who[]).find((w) => w === q.get("who")) ?? "online",
    pay: (Object.keys(PAY) as Pay[]).find((p) => p === q.get("pay")) ?? "",
    state: (Object.keys(STATE) as State[]).find((s) => s === q.get("state")) ?? "",
    mail: (Object.keys(MAIL) as MailTab[]).find((m) => m === q.get("mail")) ?? "bad",
    to: (Object.keys(MAIL_TO) as MailTo[]).find((t) => t === q.get("to")) ?? "client",
    kind: /^[a-z-]{1,20}$/.test(q.get("kind") ?? "") ? q.get("kind")! : "",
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
  const q = new URLSearchParams(v.view === "unfinished" ? { days: String(v.days) } : { view: v.view, days: String(v.days) });
  if (v.view === "sources") return `?${q}`;
  if (v.view === "emails") {
    if (v.mail !== "bad") q.set("mail", v.mail);
    if (v.to !== "client") q.set("to", v.to);
    if (v.kind) q.set("kind", v.kind);
    if (v.q) q.set("q", v.q);
    return `?${q}`;
  }
  if (v.view === "bookings") {
    if (v.who !== "online") q.set("who", v.who);
    if (v.tag) q.set("tag", v.tag);
    if (v.pay) q.set("pay", v.pay);
    if (v.state) q.set("state", v.state);
    if (v.q) q.set("q", v.q);
    return `?${q}`;
  }
  if (v.tab !== "contact") q.set("tab", v.tab);
  if (v.step) q.set("step", String(v.step));
  if (v.session) q.set("session", v.session);
  if (v.tag) q.set("tag", v.tag);
  if (v.q) q.set("q", v.q);
  if (v.sort !== "last" || v.dir !== "down") (q.set("sort", v.sort), q.set("dir", v.dir));
  return `?${q}`;
}

export const sessionOf = (r: Unfinished) => BOOKABLE.find((s) => s.id === r.session);
export const nameOf = (r: { firstName?: string; lastName?: string }) => `${r.firstName ?? ""} ${r.lastName ?? ""}`.trim();
export const isEmail = (email = "") => EMAIL.test(email);
export const digits = (phone = "") => phone.replace(/\D/g, "").replace(/^(0011)?61/, "0");
const canReach = (r: Unfinished) => isEmail(r.email) || digits(r.phone).length >= 8;
type Reach = { email?: string; phone?: string };
export const samePerson = (a: Reach, b: Reach) =>
  Boolean((a.email && a.email.toLowerCase() === b.email?.toLowerCase()) || (digits(a.phone).length >= 8 && digits(a.phone) === digits(b.phone)));

/** A booking in Acuity, however it was made (online, by phone, by the studio), as its list of bookings gives it. */
export type Appointment = {
  id?: number | string; email?: string; phone?: string; datetimeCreated?: string; firstName?: string; lastName?: string;
  type?: string; datetime?: string; calendar?: string; canceled?: boolean; paid?: string; amountPaid?: string; price?: string; certificate?: string | null;
};
/** Who made a booking, from Acuity's scheduledBy (./unfinished-page.ts): "client", "studio" or "website". */
export type MadeBy = Map<string, string>;
const MIN = 60_000;
/** A booking Acuity has from them, made while this visit was paying: the page's "booked" message never came (a phone closing the tab). */
const madeDuring = (a: Appointment, r: Unfinished) => {
  const gap = Date.parse(a.datetimeCreated ?? "") - Date.parse(r.updatedAt);
  return samePerson(a, r) && gap >= -5 * MIN && gap <= 30 * MIN;
};
export type Person = Unfinished & { tab: Tab };
/** Booked on this visit: the page said so, or Acuity has a booking from them made just then (not one the studio made for them). */
const doneWith = (appointments: Appointment[], made: MadeBy) => (r: Unfinished) =>
  Boolean(r.booked) || appointments.some((a) => made.get(String(a.id)) !== "studio" && madeDuring(a, r));

/**
 * People: someone who comes back (another day, another device) has several
 * visits, and only the latest counts; not listed at all once a later visit was
 * booked online. Someone Acuity has a newer booking for, made any other way, is
 * under "Booked since". Counts: every visit, since most people who leave never
 * give a name.
 */
export function studioReport(all: Unfinished[], now: number, days: number, appointments: Appointment[] = [], made: MadeBy = new Map()) {
  const since = now - days * 864e5;
  const rows = all.filter((r) => Number(r.expires) * 1000 > now && !isTest(r)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const quiet = (r: Unfinished) => now - Date.parse(r.updatedAt) >= QUIET_MINUTES * 60_000;
  const bookedSince = (r: Unfinished) =>
    appointments.some((a) => !a.canceled && samePerson(a, r) && Date.parse(a.datetimeCreated ?? "") >= Date.parse(r.updatedAt) - 60 * 60_000);
  const done = doneWith(appointments, made);

  const people: Person[] = [];
  const seen: Unfinished[] = [];
  for (const r of rows) {
    const known = seen.some((s) => samePerson(s, r));
    seen.push(r);
    if (known || done(r) || !quiet(r) || Date.parse(r.updatedAt) < since || !(nameOf(r) || r.phone || r.email)) continue;
    const tab: Tab = !canReach(r) ? "nameless" : bookedSince(r) ? "later" : r.contacted && r.contacted >= r.updatedAt ? "contacted" : "contact";
    people.push({ ...r, tab });
  }

  const visits = rows.filter((r) => Date.parse(r.updatedAt) >= since && (done(r) || quiet(r)));
  const booked = visits.filter(done).length;
  const reached = STEPS.map(({ step }) => visits.filter((r) => done(r) || shownStep(r) >= step).length);
  const left = reached.map((n, i) => n - (reached[i + 1] ?? booked));
  const group = (of: (r: Unfinished) => string) =>
    [...new Set(visits.map(of))].filter(Boolean).map((name) => {
      const mine = visits.filter((r) => of(r) === name);
      return { name, visits: mine.length, booked: mine.filter(done).length };
    }).sort((a, b) => b.visits - a.visits);

  // Over time: a column a day, or a week for the longer ranges.
  const span = days > 30 ? 7 : 1;
  const columns = Array.from({ length: Math.ceil(days / span) }, (_, i) => ({ from: now - (i + 1) * span * 864e5, to: now - i * span * 864e5, visits: 0, booked: 0 })).reverse();
  for (const r of visits) {
    const column = columns[columns.length - 1 - Math.floor((now - Date.parse(r.updatedAt)) / (span * 864e5))];
    if (column) (column.visits++, done(r) && column.booked++);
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

/** The studio is emailed about people who left within this (./unfinished-alert.ts): a first run never emails about everyone in the list. */
const ALERT_WITHIN = 864e5;
/** Those to email about now: to contact, left within the last day, and not emailed about within a day before this visit. */
export function toAlert(people: Person[], all: Unfinished[], now: number): Person[] {
  const told = all.filter((r) => r.alerted);
  return people.filter(
    (p) => p.tab === "contact" && !p.alerted && now - Date.parse(p.updatedAt) <= ALERT_WITHIN && !told.some((r) => samePerson(r, p) && Date.parse(r.alerted!) >= Date.parse(p.updatedAt) - ALERT_WITHIN),
  );
}

/* ───────────────────────────── bookings ───────────────────────────── */

export type How = "Website" | "Acuity page" | "Studio" | "";
/** `source`, `campaign`: the tag of the link the client came in by, when the website saw the booking made. */
export type Booking = Appointment & { how: How; who: "online" | "studio"; source: string; campaign: string };

/**
 * The bookings made in the period, newest first, and how each was made: on the website (the visit
 * says it was booked, or was paying just then), on Acuity's own page (made by the client, no visit),
 * or by the studio in Acuity. "" while who made it isn't known yet.
 */
export function bookingList(appointments: Appointment[], made: MadeBy, visits: Unfinished[], now: number, days: number): Booking[] {
  const since = now - days * 864e5;
  return appointments
    .filter((a) => Date.parse(a.datetimeCreated ?? "") >= since && !isTest(a))
    .map((a) => {
      const id = String(a.id), by = made.get(id) ?? "";
      // The visit it was booked on: the page said so, or it was paying just then.
      const visit = visits.find((v) => v.booked === id) ?? (by === "studio" ? undefined : visits.find((v) => !v.booked && madeDuring(a, v)));
      const how: How = visit?.booked === id ? "Website" : by === "studio" ? "Studio" : by === "website" || visit ? "Website" : by === "client" ? "Acuity page" : "";
      const tagged = visit?.source && !isTestTag(visit) ? visit : undefined;
      return { ...a, how, who: how === "Studio" ? "studio" : "online", source: tagged?.source ?? "", campaign: tagged?.campaign ?? "" } as Booking;
    })
    .sort((x, y) => Date.parse(y.datetimeCreated ?? "") - Date.parse(x.datetimeCreated ?? ""));
}

/* ───────────────────────────── sources ───────────────────────────── */

/** The pages a tagged link can open on, for the link maker and the Sources table. */
export const LINK_PAGES: [string, string][] = [
  ["/", "Home page"],
  ["/book-your-session", "Booking page: choose a session"],
  ...BOOKABLE.filter((s) => s.acuityId).map((s): [string, string] => [`/book-your-session?session=${s.id}`, `Book: ${s.name}`]),
  ["/first-time-visitors/intro-offer", "$45 intro offer"],
  ["/first-time-visitors", "First time visitors"],
  ["/our-packages", "All sessions and prices"],
  ["/membership", "Memberships"],
  ["/gift-certificates", "Gift certificates"],
];
const PAGE_NAMES = new Map([...LINK_PAGES, ["/membership/join", "Join a membership"], ["other", "Another page"]]);
/** The page a tagged link opened, as it is counted: one the studio links to, or "other". */
export const linkPage = (page: unknown) => (typeof page === "string" && PAGE_NAMES.has(page) ? page : "other");
/** "Memberships", or with how many opened each when there are several: "Home page (3), Memberships (2)". */
export const pagesOf = (r: SourceRow) => {
  const all = Object.entries(r.pages).sort((a, b) => b[1] - a[1]);
  return all.map(([page, n]) => `${PAGE_NAMES.get(page) ?? "Another page"}${all.length > 1 ? ` (${n})` : ""}`).join(", ");
};

/** One tag's numbers (one campaign of a source, or all of them). `pages`: how many opened each page. */
export type SourceRow = { source: string; campaign: string; arrivals: number; phone: number; computer: number; visits: number; details: number; booked: number; taken: number; pages: Record<string, number> };
/** A visit to the Join page (joinSources in ./membership.ts). */
export type JoinSource = { source: string; campaign: string; details: boolean; booked: boolean; taken: number };
export type SourceGroup = SourceRow & { campaigns: SourceRow[] };

/**
 * Where visitors came from, by the tag on the link they followed (src/lib/source.ts): for each source
 * (and each campaign under it), how many arrived on the site, started booking (opened the booking
 * page's times, or the page to join a membership), gave their details, booked or joined on that
 * visit, and what was paid for it. Counted at once, also while they are still on the page. Visits without a tag are one row of their own; their arrivals aren't counted.
 */
export function sourceReport(all: Unfinished[], arrivals: Arrival[], now: number, days: number, appointments: Appointment[] = [], made: MadeBy = new Map(), joins: JoinSource[] = []) {
  const since = now - days * 864e5;
  const fromDay = new Date(since).toLocaleDateString("en-CA", { timeZone: "Australia/Perth" });
  const done = doneWith(appointments, made);
  const visits = all.filter((r) => Number(r.expires) * 1000 > now && !isTest(r) && Date.parse(r.updatedAt) >= since);
  const gave = (r: Unfinished) => done(r) || shownStep(r) >= 5 || Boolean(nameOf(r) || r.email || r.phone);
  /** What was paid in Acuity for the booking made on this visit ($0 for a gift or package code). */
  const paid = (r: Unfinished) => {
    const a = r.booked ? appointments.find((x) => String(x.id) === r.booked) : appointments.find((x) => made.get(String(x.id)) !== "studio" && madeDuring(x, r));
    return a && !a.canceled ? Number(a.amountPaid ?? 0) || 0 : 0;
  };

  const none = () => ({ arrivals: 0, phone: 0, computer: 0, visits: 0, details: 0, booked: 0, taken: 0, pages: {} });
  const rows = new Map<string, SourceRow>();
  const row = (source: string, campaign: string) => {
    const key = `${source}\t${campaign}`;
    if (!rows.has(key)) rows.set(key, { source, campaign, ...none() });
    return rows.get(key)!;
  };
  for (const a of arrivals) {
    if (a.day < fromDay || !a.source || isTestTag(a)) continue;
    const r = row(a.source, a.campaign ?? "");
    r.arrivals += Number(a.count) || 0;
    r.phone += Number(a.phone) || 0;
    r.computer += Number(a.computer) || 0;
    for (const [k, n] of Object.entries(a)) if (k.startsWith("at:")) r.pages[k.slice(3)] = (r.pages[k.slice(3)] ?? 0) + (Number(n) || 0);
  }
  for (const v of visits) {
    const r = row(v.source ?? "", v.source ? (v.campaign ?? "") : "");
    r.visits++;
    if (gave(v)) r.details++;
    if (done(v)) (r.booked++, (r.taken += paid(v)));
  }
  for (const j of joins) {
    const r = row(j.source, j.source ? j.campaign : "");
    r.visits++;
    if (j.details) r.details++;
    if (j.booked) (r.booked++, (r.taken += j.taken));
  }

  const add = (a: SourceRow, b: SourceRow): SourceRow => ({
    ...a, arrivals: a.arrivals + b.arrivals, phone: a.phone + b.phone, computer: a.computer + b.computer,
    visits: a.visits + b.visits, details: a.details + b.details, booked: a.booked + b.booked, taken: a.taken + b.taken,
    pages: Object.fromEntries([...new Set([...Object.keys(a.pages), ...Object.keys(b.pages)])].map((k) => [k, (a.pages[k] ?? 0) + (b.pages[k] ?? 0)])),
  });
  const most = (x: SourceRow, y: SourceRow) => y.arrivals - x.arrivals || y.visits - x.visits || x.campaign.localeCompare(y.campaign);
  const groups: SourceGroup[] = [...new Set([...rows.values()].map((r) => r.source))].map((source) => {
    const campaigns = [...rows.values()].filter((r) => r.source === source).sort(most);
    const total = campaigns.reduce(add, { source, campaign: "", ...none() });
    // Campaigns are shown under a source only when it has some.
    return { ...total, campaigns: campaigns.some((c) => c.campaign) ? campaigns : [] };
  });
  const tagged = groups.filter((g) => g.source).sort(most);
  const untagged = groups.find((g) => !g.source) ?? { source: "", campaign: "", ...none(), campaigns: [] };
  const sum = (key: "arrivals" | "booked" | "taken") => tagged.reduce((n, g) => n + g[key], 0);
  return { tagged, untagged, arrivals: sum("arrivals"), booked: sum("booked"), taken: sum("taken") };
}
export type Sources = ReturnType<typeof sourceReport>;

/** What the Bookings page's search box looks through. */
export const findBooking = (b: Booking) => `${nameOf(b)} ${b.email ?? ""} ${b.phone ?? ""} ${digits(b.phone)} ${b.type ?? ""}`.toLowerCase();
/** How a booking was paid for: by a code, paid, still owing, or nothing to pay. */
export const payOf = (b: Appointment): Pay => (b.certificate ? "code" : String(b.paid) === "yes" ? "paid" : Number(b.price ?? 0) ? "unpaid" : "free");
/** Whether the Bookings page shows this booking, for what was asked. */
export const bookingMatches = (b: Booking, a: Ask) =>
  (a.who === "all" || b.who === a.who) && tagMatches(b.source, a.tag) && (!a.pay || payOf(b) === a.pay) && (!a.state || (a.state === "off") === Boolean(b.canceled)) &&
  a.q.toLowerCase().split(/\s+/).every((w) => findBooking(b).includes(w));

/** What the search box looks through. */
export const findable = (r: Unfinished) => `${nameOf(r)} ${r.email ?? ""} ${r.phone ?? ""} ${digits(r.phone)} ${sessionOf(r)?.name ?? ""}`.toLowerCase();
/** What a column sorts by; "" goes last either way round. The page's script sorts by the same values. */
export const sortValue: Record<Sort, (r: Unfinished) => string | number> = {
  last: (r) => Date.parse(r.updatedAt), step: (r) => shownStep(r), name: (r) => nameOf(r).toLowerCase(),
  email: (r) => (r.email ?? "").toLowerCase(), booking: (r) => `${sessionOf(r)?.name ?? ""} ${r.time}`.trim().toLowerCase(),
};

export const matches = (r: Person, a: Ask) =>
  r.tab === a.tab && (!a.step || shownStep(r) === a.step) && (!a.session || r.session === a.session) && tagMatches(r.source, a.tag) &&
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
export const cell = (v: string | number) => {
  const s = String(v);
  return `"${(/^[=+\-@\t]/.test(s) && !/^\+[\d ]+$/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

/** The Sources page as a CSV file: a row for each source, then one for each of its campaigns, and the visits without a tag. */
export function sourcesSheet(r: Sources, acuityDown = false) {
  const lines: (string | number)[][] = [["Source", "Campaign", "Page the link opened", "Arrived", "On phones", "On computers", "Started booking", "Gave details", "Booked", "Taken ($)", "Booked per arrival"]];
  const line = (g: SourceRow, campaign: string) =>
    lines.push([g.source ? tagName(g.source) : "No tag", campaign, pagesOf(g), ...(g.source ? [g.arrivals, g.phone, g.computer] : ["", "", ""]), g.visits, g.details, g.booked, g.taken.toFixed(2), g.source && g.arrivals ? `${Math.round((g.booked / g.arrivals) * 100)}%` : ""]);
  for (const g of r.tagged) {
    line(g, g.campaigns.length ? "All campaigns" : "");
    for (const c of g.campaigns) line(c, c.campaign || "No campaign");
  }
  if (r.untagged.visits) line(r.untagged, "");
  if (acuityDown) lines.push(["Acuity could not be reached, so bookings and money taken may be missing."]);
  return "\ufeff" + lines.map((l) => l.map(cell).join(",")).join("\r\n");
}

/** The people on the page as it is filtered and sorted, as a CSV file. */
export function spreadsheet(people: Person[], a: Ask) {
  const stamp: Intl.DateTimeFormatOptions = { weekday: undefined, year: "numeric" };
  const lines = [["Name", "Email", "Phone", "Booking", "Price", "Time chosen (Perth)", "Left at", "Where", "Last seen (Perth)", "Status", "Source", "Campaign"]];
  for (const p of sortPeople(people.filter((r) => matches(r, a)), a)) {
    const s = sessionOf(p);
    lines.push([nameOf(p), p.email ?? "", p.phone ?? "", s?.name ?? "", String(s?.price ?? ""), p.time ? perth(p.time, stamp) : "", stepOf(p).name, stepOf(p).where, perth(p.updatedAt, stamp), TABS[p.tab], p.source ?? "", p.campaign ?? ""]);
  }
  // The mark at the start tells Excel the file is UTF-8.
  return "\ufeff" + lines.map((l) => l.map(cell).join(",")).join("\r\n");
}
