// Which emails a booking is owed, from what Acuity says now and what we last knew about it
// (its "snapshot"). No AWS or Acuity calls here, so every case can be tested on its own.
//
// A booking is owed:
//   new          once, when it is first a real booking (paid, or made by the studio or the client)
//   rescheduled  each time its time changes
//   cancelled    once, when it is cancelled
// and nothing for what the system does by itself: a time the website held for payment and let go,
// or a booking moved to another therapist's calendar at the same time.
import { ASKING_TYPES, FIELDS, STRETCH_TYPES } from "../../src/lib/session-questions";
import { BILJANA, RAY, therapistFor } from "../../src/lib/therapist";

/** An appointment as Acuity's API returns it (only the fields used here). */
export type Appt = {
  id: number;
  datetime: string;
  datetimeCreated?: string;
  calendarID: number | string;
  calendar?: string;
  type?: string;
  appointmentTypeID?: number;
  canceled?: boolean;
  paid?: string;
  amountPaid?: string;
  price?: string;
  certificate?: string | null;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  scheduledBy?: string | null;
  confirmationPage?: string;
  /** Minutes, as a string. */
  duration?: string | number;
  forms?: { id?: number; name?: string; values?: { fieldID?: number; name?: string; value?: string }[] }[];
};

/** Who made the booking: the client in Acuity's scheduler, the studio in Acuity, or the website's server (through the API). */
export type Maker = "client" | "studio" | "website";

export type Snapshot = {
  datetime: string;
  calendarID: number;
  calendar: string;
  type: string;
  canceled: boolean;
  paid: string;
  madeBy: Maker;
  /** The "new" email was sent, or deliberately not needed. */
  announced: boolean;
  /** The "cancelled" email was sent, or deliberately not needed. */
  cancelNoticed: boolean;
  /** How many times its time has changed (each change gets its own email). */
  changes: number;
  /** The client's "booked" email is owed but waits for the gender answer, to name the right therapist. */
  clientPending?: boolean;
  /** The studio's "new booking" email is owed but waits for the questions the website asks after payment. */
  studioPending?: boolean;
  /**
   * Whether the studio has the client's answers to the questions (health, focus): true once its
   * "new booking" email carried them or an "answers" email did; false while it's owed them, sent
   * when the client answers on the questions page (/before-your-session). Unset for bookings it
   * isn't kept for (the studio's own, and those from before it was kept).
   */
  answersKnown?: boolean;
  /** The therapist last known for it, kept if the booking later moves to a calendar with no therapist. */
  therapist?: string;
  /** When its time last changed (no reminder for a session moved to within 26 hours: the "new time" email told them). */
  movedAt?: string;
  firstSeen: string;
  seenAt: string;
};

export type Change = {
  kind: "new" | "rescheduled" | "cancelled" | "answers";
  /** Tells one change of a kind from the next, so each is emailed once. */
  version: string;
  was?: { datetime: string; calendar: string };
  studio: boolean;
  client: boolean;
  /** A cancellation that came before the studio's "new booking" email went (it was waiting for the answers). */
  early?: boolean;
};

export type Settings = {
  /** When the new system started (ms): bookings made earlier are never announced, so turning it on sends nothing old. */
  start: number;
  /** The Acuity user the website's server books with: its bookings say scheduledBy = this. */
  apiUser: string;
  /** The website's own server already emails "New booking" and "Booked" for the bookings it makes. */
  websiteSendsNew: boolean;
  /**
   * The website's server keeps a time with an unpaid booking while the client pays (the hold flow
   * on the live site until the new booking page replaces it). Off once it's gone: a booking made with
   * the server's Acuity login (Basecase's, also used to book by hand in Acuity) is then a real booking,
   * paid or not, and is emailed like any other.
   */
  websiteHolds: boolean;
  /** Our system sends the client's emails (Acuity's own client emails switched off). */
  clientEmails: boolean;
};

/** Acuity writes "+0800" where JavaScript wants "+08:00". NaN if it can't be read. */
export const when = (acuityTime: string | undefined | null) =>
  acuityTime ? Date.parse(String(acuityTime).replace(/([+-]\d{2})(\d{2})$/, "$1:$2")) : NaN;

export function madeBy(a: Appt, apiUser: string): Maker {
  const by = String(a.scheduledBy ?? "").trim().toLowerCase();
  if (!by) return "client";
  return apiUser && by === apiUser.toLowerCase() ? "website" : "studio";
}

/** A form answer on the booking ("" if none). */
export const answer = (a: Appt, field: number) =>
  String((a.forms ?? []).flatMap((f) => f.values ?? []).find((v) => Number(v.fieldID) === field)?.value ?? "").trim();

export const isStretch = (a: Appt) => STRETCH_TYPES.includes(Number(a.appointmentTypeID));

/**
 * The therapist to name in emails ("" when it isn't known). On the website the gender question comes
 * first and only that therapist's times are shown, so the calendar a booking is made on is the
 * therapist (women with Biljana, everyone else with Ray). A gender answer on the booking applies the
 * same rule. The studio's own bookings: the calendar it chose. A client booking straight on Acuity's
 * page with no gender answer is never named from its calendar: Acuity puts them with whoever is free.
 * If the booking later moves to a calendar with no therapist (StretchFLEX), the one known before is kept.
 */
export function therapistName(a: Appt, by: Maker, known = ""): string {
  const cal = Number(a.calendarID);
  const onCalendar = cal === BILJANA.calendar ? BILJANA.name : cal === RAY.calendar ? RAY.name : "";
  const gender = isStretch(a) && by !== "studio" ? answer(a, FIELDS.gender) : "";
  if (gender) return therapistFor(gender).name;
  if (by === "client") return known;
  return onCalendar || known;
}

/** How long a client's "booked" email waits for the gender answer before going without a therapist's name. */
export const THERAPIST_WAIT_MS = 10 * 60_000;

/**
 * True while a stretch session booked straight in Acuity's scheduler (not through the website's
 * gender-first steps) has no gender answer yet and is under 10 minutes old: Acuity puts these with
 * whoever is free, so the calendar isn't the answer yet.
 */
export function therapistPending(a: Appt, by: Maker, nowMs: number): boolean {
  if (by !== "client" || !isStretch(a) || answer(a, FIELDS.gender)) return false;
  const made = when(a.datetimeCreated);
  return Number.isFinite(made) && nowMs - made < THERAPIST_WAIT_MS;
}

/** How long the studio's "new booking" email waits for the answers to the questions asked after payment. */
export const ANSWERS_WAIT_MS = 10 * 60_000;
/** A session that has the questions (health, focus). */
const asks = (a: Appt) => ASKING_TYPES.includes(Number(a.appointmentTypeID));

/**
 * True while a client's booking of a session the website asks questions for has no answers yet and is
 * under 10 minutes old. The website asks them straight after payment, so the studio's email waits a
 * little for them rather than arriving without them. (Bookings the studio makes aren't asked.)
 */
export function answersPending(a: Appt, by: Maker, nowMs: number): boolean {
  if (by === "studio" || !ASKING_TYPES.includes(Number(a.appointmentTypeID)) || answer(a, FIELDS.health)) return false;
  const made = when(a.datetimeCreated);
  return Number.isFinite(made) && nowMs - made < ANSWERS_WAIT_MS;
}

export function decide(a: Appt, snap: Snapshot | null, s: Settings, now: string): { snap: Snapshot; changes: Change[]; note: string } {
  const by = snap?.madeBy ?? madeBy(a, s.apiUser);
  const paid = String(a.paid ?? "") === "yes";
  // A time the website's server holds while the client pays on Acuity's payment page.
  const held = by === "website" && !paid && s.websiteHolds;
  const next: Snapshot = {
    datetime: a.datetime,
    calendarID: Number(a.calendarID),
    calendar: String(a.calendar ?? snap?.calendar ?? ""),
    type: String(a.type ?? snap?.type ?? ""),
    canceled: Boolean(a.canceled),
    paid: String(a.paid ?? ""),
    madeBy: by,
    announced: snap?.announced ?? false,
    cancelNoticed: snap?.cancelNoticed ?? false,
    changes: snap?.changes ?? 0,
    clientPending: snap?.clientPending ?? false,
    studioPending: snap?.studioPending ?? false,
    answersKnown: snap?.answersKnown,
    movedAt: snap?.movedAt,
    firstSeen: snap?.firstSeen ?? now,
    seenAt: now,
  };
  // Not learnt from the calendar while it's still "whoever was free" (see therapistPending).
  next.therapist = therapistPending(a, by, Date.parse(now)) ? (snap?.therapist ?? "") : therapistName(a, by, snap?.therapist ?? "");
  const changes: Change[] = [];
  const nowMs = Date.parse(now);

  // First sight of a booking made before the system started: remember it, email nothing.
  if (!snap && !(when(a.datetimeCreated) >= s.start)) {
    next.announced = true;
    next.cancelNoticed = next.canceled;
    return { snap: next, changes, note: "made before the new system started" };
  }

  if (a.canceled) {
    if (next.cancelNoticed) return { snap: next, changes, note: "cancellation already handled" };
    next.cancelNoticed = true;
    next.announced = true;
    // The client always hears of a cancellation, even one made while their "booked" email still
    // waited for the therapist: they know they booked, and it confirms the cancel went through.
    // The studio hears of every cancellation, even one that came while its "new booking" email still
    // waited for the answers: it may have been paid for, and need a refund. That email says so.
    const early = Boolean(snap?.studioPending);
    next.clientPending = false;
    next.studioPending = false;
    if (held) return { snap: next, changes, note: "a time held for payment was let go" };
    const client = s.clientEmails;
    changes.push({ kind: "cancelled", version: "1", studio: true, client, ...(early ? { early } : {}) });
    return { snap: next, changes, note: early ? "cancelled before the studio's new booking email went" : "cancelled" };
  }

  if (!next.announced) {
    if (held) return { snap: next, changes, note: "waiting for payment" };
    next.announced = true;
    if (by === "website" && s.websiteSendsNew) return { snap: next, changes, note: "the website emails these itself" };
    // The studio knows about a booking it made; the client is told either way.
    const studio = by !== "studio";
    const wait = s.clientEmails && therapistPending(a, by, nowMs);
    const studioWait = studio && answersPending(a, by, nowMs);
    if (wait) next.clientPending = true;
    if (studioWait) next.studioPending = true;
    const toStudio = studio && !studioWait;
    const toClient = s.clientEmails && !wait;
    if (toStudio && asks(a)) next.answersKnown = Boolean(answer(a, FIELDS.health));
    if (toStudio || toClient) changes.push({ kind: "new", version: "1", studio: toStudio, client: toClient });
    return {
      snap: next,
      changes,
      note: (studio ? "new booking" : "new booking made by the studio") + (wait ? "; client email waits for the therapist" : "") + (studioWait ? "; studio email waits for the answers" : ""),
    };
  }

  // The client's "booked" email, once the therapist is known (or the wait is over).
  let toldNow = false;
  if (snap?.clientPending) {
    if (!s.clientEmails) next.clientPending = false;
    else if (!therapistPending(a, by, nowMs)) {
      next.clientPending = false;
      toldNow = true;
      changes.push({ kind: "new", version: "1", studio: false, client: true });
    }
  }

  // The studio's "new booking" email, once the answers are in (or the wait is over).
  let studioToldNow = false;
  if (snap?.studioPending && !answersPending(a, by, nowMs)) {
    next.studioPending = false;
    studioToldNow = true;
    if (asks(a)) next.answersKnown = Boolean(answer(a, FIELDS.health));
    changes.push({ kind: "new", version: "1", studio: true, client: false });
  }

  // The client answered the questions after the studio's "new booking" email went: the answers, to the studio.
  let answersNow = false;
  if (snap?.answersKnown === false && !studioToldNow && answer(a, FIELDS.health)) {
    next.answersKnown = true;
    answersNow = true;
    changes.push({ kind: "answers", version: "1", studio: true, client: false });
  }

  if (snap && a.datetime !== snap.datetime) {
    next.changes = (snap.changes ?? 0) + 1;
    next.movedAt = now;
    changes.push({
      kind: "rescheduled",
      version: String(next.changes),
      was: { datetime: snap.datetime, calendar: snap.calendar },
      // Likewise the studio: its "new booking" email, sent now or still to come, shows the new time.
      studio: !studioToldNow && !next.studioPending,
      // A client just sent "booked" (with the new time), or still waiting for it, needs no "new time" email.
      client: s.clientEmails && !toldNow && !next.clientPending,
    });
    // Nothing to send if both have yet to hear of it at all.
    const last = changes[changes.length - 1];
    if (!last.studio && !last.client) changes.pop();
    return { snap: next, changes, note: "rescheduled" };
  }
  if (toldNow || studioToldNow || answersNow)
    return { snap: next, changes, note: [toldNow && "client told, therapist known", studioToldNow && "studio told, answers in", answersNow && "answers sent to the studio"].filter(Boolean).join("; ") };

  // Same time, maybe another calendar: the system assigning a therapist. Nothing to send.
  return { snap: next, changes, note: snap && Number(a.calendarID) !== snap.calendarID ? "moved to another calendar" : "no change" };
}

/** True when what Acuity's list shows differs from the snapshot, so the booking needs a closer look. */
export function differs(a: Appt, snap: Snapshot | null): boolean {
  if (!snap) return true;
  return (
    a.datetime !== snap.datetime ||
    Boolean(a.canceled) !== snap.canceled ||
    Number(a.calendarID) !== snap.calendarID ||
    String(a.paid ?? "") !== snap.paid ||
    !snap.announced ||
    Boolean(snap.clientPending) ||
    Boolean(snap.studioPending)
  );
}

/* ─────────────── Wording shared by the emails ─────────────── */

const PERTH = "Australia/Perth";

/** "Tue 5 Jan, 10:30 am" in Perth time. */
export function perth(acuityTime: string): string {
  const t = when(acuityTime);
  if (!Number.isFinite(t)) return String(acuityTime ?? "");
  const d = new Date(t);
  // Built from parts: how en-AU joins them ("Wed, 20 Jan" or "Wed 20 Jan") differs between Node versions.
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-AU", { timeZone: PERTH, weekday: "short", day: "numeric", month: "short" }).formatToParts(d).map((x) => [x.type, x.value]));
  const time = d.toLocaleTimeString("en-AU", { timeZone: PERTH, hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s+/g, " ").toLowerCase();
  return `${p.weekday} ${p.day} ${p.month}, ${time}`;
}

/** The Perth date (YYYY-MM-DD) a moment falls on. */
export const perthDay = (ms: number) => new Date(ms).toLocaleDateString("en-CA", { timeZone: PERTH });

/** What the refund policy says for a cancellation made `hours` before the session. */
export function refundRule(hours: number): string {
  if (hours >= 48) return "48 hours' notice or more: full refund, or a free reschedule.";
  if (hours >= 24) return "24 to 48 hours' notice: a free reschedule, or a 50% refund.";
  return "Under 24 hours' notice: charged in full (no refund).";
}

export const fullName = (a: Pick<Appt, "firstName" | "lastName">) => `${a.firstName ?? ""} ${a.lastName ?? ""}`.trim();

export const money = (v: unknown) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) && n > 0 ? `$${Number.isInteger(n) ? n : n.toFixed(2)}` : "";
};
